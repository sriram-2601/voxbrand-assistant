import mongoose from "mongoose";

// MongoDB schema mirrors the demo repository's JSON document. Audio bytes
// are intentionally excluded; only text transcripts are persisted.
const { Schema } = mongoose;
const product = new Schema({
  id: String, name: String, maker: String, category: String, price: Number,
  rating: Number, image: String, specs: [String], inStock: Boolean,
  description: String, reason: String, demo: Boolean,
}, { _id: false });
const message = new Schema({
  id: String, role: { type: String, enum: ["user", "assistant"] },
  content: String, createdAt: String, mode: { type: String, enum: ["text", "voice"] },
}, { _id: false });
const cartItem = new Schema({ product, quantity: Number }, { _id: false });
const cart = new Schema({
  brandId: String, items: [cartItem], subtotal: Number,
  shipping: Number, total: Number, currency: String,
}, { _id: false });
const brand = new Schema({
  id: String, name: String, color: String, type: String, status: String,
  description: String, services: [String], demo: Boolean,
  instructions: String, knowledgeBase: String, catalogUrl: String, cartUrl: String, orderUrl: String,
}, { _id: false });
const document = new Schema({
  conversations: [{
    _id: false, id: String, brandId: String, title: String, createdAt: String,
    messages: [message], products: [product], feedback: Number,
    requirements: {
      category: String, budget: Number, usage: String, brandPreference: String, features: [String],
    },
  }],
  carts: { type: Map, of: { type: Map, of: Number } },
  orders: [{
    _id: false, id: String, brandId: String, total: Number, status: String,
    createdAt: String, delivery: String, items: [cartItem], demo: Boolean,
  }],
  checkouts: [{ _id: false, id: String, cart, delivery: String, expiresAt: String, disclaimer: String }],
  configs: [brand],
  activity: [{ _id: false, id: String, type: String, label: String, createdAt: String }],
  tickets: [{ _id: false, id: String, brandId: String, message: String, createdAt: String }],
}, { _id: false, minimize: false });
export const sessionSchema = new Schema({
  _id: { type: String, required: true },
  document: { type: document, required: true },
}, { timestamps: true, minimize: false });
sessionSchema.index({ updatedAt: 1 }, { expireAfterSeconds: 604800 });
export const MongoSession = mongoose.models.VoxSession ?? mongoose.model("VoxSession", sessionSchema);
