const Orders = require("../models/Order");
const Product = require("../models/Products");

// GET /api/orders
exports.listOrders = async (req, res, next) => {
  try {
    const {
      page = 1,
      limit = 20,
      status,
      search, // search by orderId or customer name
    } = req.query;

    const query = {};
    if (status) query.status = status;
    if (search) {
      query.$or = [
        { orderId: { $regex: search, $options: "i" } },
        { "customer.name": { $regex: search, $options: "i" } },
      ];
    }

    const orders = await Orders.find(query)
      .sort({ placedAt: -1 })
      .skip((page - 1) * limit)
      .limit(Number(limit));

    const total = await Orders.countDocuments(query);

    res.json({
      data: orders,
      total,
      page: Number(page),
      limit: Number(limit),
    });
  } catch (err) {
    next(err);
  }
};

// GET /api/orders/:id
exports.getOrder = async (req, res, next) => {
  try {
    const order = await Orders.findById(req.params.id);
    if (!order) return res.status(404).json({ message: "Order not found" });
    res.json(order);
  } catch (err) {
    next(err);
  }
};

// PATCH /api/orders/:id/status
exports.updateStatus = async (req, res, next) => {
  try {
    const { status } = req.body;
    const allowed = [
      "pending",
      "shipped",
      "delivered",
      "issue",
      "cancelled",
      "complete",
      "paid",
      "unpaid",
    ];
    if (!allowed.includes(status)) {
      return res.status(400).json({ message: "Invalid status" });
    }

    const order = await Orders.findByIdAndUpdate(
      req.params.id,
      { status },
      { new: true }
    );

    if (!order) return res.status(404).json({ message: "Order not found" });
    res.json(order);
  } catch (err) {
    next(err);
  }
};

// POST /api/orders
exports.createOrder = async (req, res, next) => {
  try {
    const payload = req.body;
    if (!payload.orderId) {
      return res.status(400).json({ message: "orderId is required" });
    }

    if (!Array.isArray(payload.items) || payload.items.length === 0) {
      return res.status(400).json({ message: "At least one order item is required" });
    }

    const existingOrder = await Orders.exists({ orderId: payload.orderId });
    if (existingOrder) {
      return res.status(409).json({ message: "orderId already exists" });
    }

    const order = new Orders(payload);
    await order.validate();

    const quantitiesByProduct = payload.items.reduce((acc, item) => {
      const productId = item.productId?.toString();
      const quantity = Number(item.quantity || 0);

      if (!productId || !Number.isFinite(quantity) || quantity <= 0) return acc;
      const key = `${productId}:${item.size || ""}`;
      acc.set(key, { productId, size: item.size, quantity: (acc.get(key)?.quantity || 0) + Math.floor(quantity) });
      return acc;
    }, new Map());

    for (const { productId, size, quantity } of quantitiesByProduct.values()) {
      const sizedProduct = await Product.findById(productId);
      if (sizedProduct?.productType === "tshirt") {
        const variant = sizedProduct.availableSizes.find((entry) => entry.size === size);
        if (!variant) return res.status(400).json({ message: `${sizedProduct.title} requires an available size` });
        const itemColours = payload.items.filter((item) => item.productId?.toString() === productId && item.size === size).map((item) => item.colour);
        if (itemColours.some((colour) => !colour || !sizedProduct.colorVariants.includes(colour))) return res.status(400).json({ message: `${sizedProduct.title} requires a valid colour` });
        if (variant.stock < quantity) return res.status(409).json({ message: `${sizedProduct.title} size ${size} has only ${variant.stock} item(s) available` });
        variant.stock -= quantity;
        await sizedProduct.save();
        continue;
      }
      const updatedProduct = await Product.findOneAndUpdate(
        {
          _id: productId,
          isSoldOut: { $ne: true },
          isPurchasable: { $ne: false },
          $expr: { $gte: [{ $ifNull: ["$stock", 1] }, quantity] },
        },
        [
          {
            $set: {
              stock: { $subtract: [{ $ifNull: ["$stock", 1] }, quantity] },
            },
          },
          {
            $set: {
              isSoldOut: { $lte: ["$stock", 0] },
              isPurchasable: { $gt: ["$stock", 0] },
            },
          },
        ],
        { new: true }
      );

      if (!updatedProduct) {
        const product = await Product.findById(productId);
        if (!product) {
          return res.status(404).json({ message: "Product not found" });
        }

        const currentStock = Number.isFinite(Number(product.stock))
          ? Number(product.stock)
          : 1;
        const message =
          product.isSoldOut || product.isPurchasable === false
            ? `${product.title} is sold out`
            : `${product.title} has only ${currentStock} item(s) available`;

        return res.status(409).json({ message });
      }
    }

    await order.save();
    res.status(201).json(order);
  } catch (err) {
    // handle unique conflict on orderId gracefully
    if (err.code === 11000) {
      return res.status(409).json({ message: "orderId already exists" });
    }
    next(err);
  }
};
