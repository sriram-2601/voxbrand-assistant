import { randomUUID } from "node:crypto";
import { getBrand, brandProducts } from "./catalogue";
import { HttpError } from "./errors";
import type { Cart, Checkout, Conversation, SessionDocument } from "./types";

export const now = () => new Date().toISOString();
export function event(doc: SessionDocument, type: string, label: string) {
  doc.activity.unshift({ id: randomUUID(), type, label, createdAt: now() });
  doc.activity = doc.activity.slice(0, 500);
}
export function conversation(doc: SessionDocument, id: string): Conversation {
  const value = doc.conversations.find(c => c.id === id);
  if (!value) throw new HttpError(404, "Conversation not found in this session. Start a new conversation.");
  return value;
}
export function getCart(doc: SessionDocument, brandId: string): Cart {
  getBrand(doc, brandId);
  const products = brandProducts(doc, brandId);
  const items = Object.entries(doc.carts[brandId] ?? {}).flatMap(([id, quantity]) => {
    const product = products.find(p => p.id === id);
    return product ? [{ product, quantity }] : [];
  });
  const subtotal = items.reduce((sum, item) => sum + item.product.price * item.quantity, 0);
  return { brandId, items, subtotal, shipping: 0, total: subtotal, currency: "INR" };
}
export function addToCart(doc: SessionDocument, brandId: string, productId: string, quantity: number) {
  const product = brandProducts(doc, brandId).find(p => p.id === productId);
  if (!product) throw new HttpError(404, "Product not available in this brand catalogue.");
  if (!product.inStock) throw new HttpError(409, "This sample product is out of stock.");
  const cart = doc.carts[brandId] ??= {};
  const total = (cart[productId] ?? 0) + quantity;
  if (total > 10) throw new HttpError(400, "The demo supports at most 10 of each product.");
  cart[productId] = total;
  // Cart changes invalidate prepared checkouts, preventing stale totals.
  doc.checkouts = doc.checkouts.filter(c => c.cart.brandId !== brandId);
  event(doc, "cart", `${product.maker} ${product.name} added to cart`);
  return getCart(doc, brandId);
}
export function removeFromCart(doc: SessionDocument, brandId: string, productId: string) {
  getBrand(doc, brandId);
  delete doc.carts[brandId]?.[productId];
  doc.checkouts = doc.checkouts.filter(c => c.cart.brandId !== brandId);
  event(doc, "cart_remove", "Product removed from cart");
  return getCart(doc, brandId);
}
export function prepare(doc: SessionDocument, brandId: string, delivery: string): Checkout {
  const cart = getCart(doc, brandId);
  if (!cart.items.length) throw new HttpError(400, "Add a product before reviewing checkout.");
  if (cart.items.some((i: any) => !i.product.inStock)) throw new HttpError(409, "A product is out of stock.");
  doc.checkouts = doc.checkouts.filter(c => c.cart.brandId !== brandId);
  const checkout: Checkout = {
    id: randomUUID(), cart: structuredClone(cart), delivery,
    expiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
    disclaimer: "Demo only. No payment, purchase or real delivery will occur. Sample prices include illustrative taxes; shipping is ₹0. Do not enter your real address, card details, passwords or OTPs.",
  };
  doc.checkouts.push(checkout);
  return checkout;
}
export function confirm(doc: SessionDocument, checkoutId: string) {
  const checkout = doc.checkouts.find(c => c.id === checkoutId);
  if (!checkout || new Date(checkout.expiresAt).getTime() < Date.now()) throw new HttpError(409, "Checkout expired or cart changed. Please review your cart again.");
  const current = getCart(doc, checkout.cart.brandId);
  if (JSON.stringify(current) !== JSON.stringify(checkout.cart)) throw new HttpError(409, "Your cart changed. Review the new total.");
  const order = {
    id: `DEMO-${randomUUID().slice(0, 8).toUpperCase()}`, brandId: checkout.cart.brandId,
    total: current.total, status: "Confirmed (simulation — no shipment)",
    createdAt: now(), delivery: checkout.delivery, items: current.items, demo: true,
  };
  doc.orders.unshift(order);
  doc.carts[order.brandId] = {};
  doc.checkouts = doc.checkouts.filter(c => c.id !== checkoutId);
  event(doc, "order", "Demo checkout confirmed — no payment made");
  return order;
}
export function support(doc: SessionDocument, brandId: string, message: string) {
  getBrand(doc, brandId);
  const ticket = { id: `DEMO-SR-${randomUUID().slice(0, 8).toUpperCase()}`, brandId, message, createdAt: now() };
  doc.tickets.unshift(ticket);
  event(doc, "support", "Demo support request recorded");
  return { id: ticket.id, message: `Demo request ${ticket.id} recorded. No real representative has been contacted. For actual support, use the brand's official website.` };
}
