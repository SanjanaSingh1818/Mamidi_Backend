const mongoose = require("mongoose");

const SIDE_IMAGE_LIMIT = 12;

const imageSchema = {
  type: {
    type: String,
    enum: ["file"],
  },
  value: String,
};

const productSchema = new mongoose.Schema(
  {
    // MAIN IMAGE
    main: {
      type: [imageSchema],
      default: [],
      validate: {
        validator: (images) => images.length === 1,
        message: "A product must have exactly one main image",
      },
    },

    // SIDE IMAGES (UP TO 12)
    sideImages: {
      type: [imageSchema],
      default: [],
      validate: {
        validator: (images) => images.length <= SIDE_IMAGE_LIMIT,
        message: `A product can have at most ${SIDE_IMAGE_LIMIT} side images`,
      },
    },

    title: String,
    productType: { type: String, enum: ["handmade", "tshirt"], default: "handmade" },
    availableSizes: [{
      size: { type: String, enum: ["S", "M", "L", "XL", "XXL"] },
      stock: { type: Number, min: 0, default: 0 },
    }],
    colorVariants: { type: [String], default: [] },
    washCare: String,
    specifications: { type: [String], default: [] },
    price: String,
    description: String,
    Occasion: String,
    Type: String,
    Material: String,
    Colour: String,
    Dimensions: String,
    Pages: String,
    Print: String,
    stock: {
      type: Number,
      min: 0,
      default: 1,
    },
    isSoldOut: {
      type: Boolean,
      default: false,
    },
    isPurchasable: {
      type: Boolean,
      default: true,
    },
  },
  {
    collection: "Products",
  }
);

productSchema.pre("validate", function syncAvailability(next) {
  if (this.productType === "tshirt") {
    this.stock = (this.availableSizes || []).reduce((total, entry) => total + Math.max(0, Math.floor(Number(entry.stock) || 0)), 0);
  }
  const stock = Number(this.stock);

  if (Number.isFinite(stock)) {
    this.stock = Math.max(0, Math.floor(stock));
  }

  if (this.stock <= 0) {
    this.isSoldOut = true;
    this.isPurchasable = false;
  } else if (this.isSoldOut) {
    this.isPurchasable = false;
  } else {
    this.isPurchasable = true;
  }

  next();
});

productSchema.statics.SIDE_IMAGE_LIMIT = SIDE_IMAGE_LIMIT;

module.exports = mongoose.model(
  "Products",
  productSchema
);
