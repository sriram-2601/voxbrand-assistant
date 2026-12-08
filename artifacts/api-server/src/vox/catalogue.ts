import type { Brand, Product, SessionDocument } from "./types";
import { HttpError } from "./errors";

export const brands: Brand[] = [
  {
    id: "amazon", name: "Amazon", color: "#FF9900", type: "shopping",
    status: "Demo connected", description: "Find your next great thing. A smarter way to shop.",
    services: ["Product discovery", "Comparisons", "Shopping cart", "Order tracking"],
    demo: true, instructions: "Be a helpful, concise shopping advisor. Ask one relevant question at a time.",
    knowledgeBase: "SIMULATED policies only: sample eligible products can be returned within 7 days of delivery. The demo has free shipping; catalogue prices include sample taxes. Orders here are simulations, not Amazon orders. For real purchases or returns, use the official brand website.",
    catalogUrl: "", cartUrl: "", orderUrl: "",
  },
  {
    id: "flipkart", name: "Flipkart", color: "#2874F0", type: "shopping",
    status: "Demo connected", description: "Discover the right fit, at the right budget.",
    services: ["Product discovery", "Comparisons", "Shopping cart", "Order tracking"],
    demo: true, instructions: "Help shoppers in India find value. Quote INR and make the sample-data limitation clear.",
    knowledgeBase: "SIMULATED policies only: sample replacement requests can be raised within 7 days for eligible electronics. Delivery is free in this demo. Prices and ratings are samples, not current Flipkart data. For actual services visit the official brand website.",
    catalogUrl: "", cartUrl: "", orderUrl: "",
  },
  {
    id: "jio", name: "Jio", color: "#2145D3", type: "telecom",
    status: "Demo connected", description: "Support that listens. Get connected, stay connected.",
    services: ["Broadband plans", "Recharge guidance", "Troubleshooting", "Service requests"],
    demo: true, instructions: "You are a simulated telecom support agent. Never claim to access an account, recharge a number or schedule an actual engineer.",
    knowledgeBase: "DEMO ONLY, NOT LIVE JIO PLANS: Sample Fiber Essential is ₹499/month plus 18% GST, 30 Mbps; Sample Fiber Plus is ₹799/month plus 18% GST, 100 Mbps. Sample mobile recharge is ₹299/28 days with 1.5 GB/day; this is fictitious illustrative data. Troubleshooting: check power and cables, restart router for 30 seconds, wait 3 minutes, check another device. Never ask for OTP/password. If unresolved create a DEMO service ticket; no real support agent is notified. Real plans, cancellation and recharges must use official Jio channels.",
    catalogUrl: "", cartUrl: "", orderUrl: "",
  },
];

type Seed = Omit<Product, "image" | "reason" | "demo" | "description"> & { description?: string };
const seed: Seed[] = [
  { id: "laptop-1", name: "IdeaPad Slim 5", maker: "Lenovo", category: "laptop", price: 56990, rating: 4.5, specs: ["AMD Ryzen 7 7730U", "16 GB RAM", "512 GB SSD", '14″ FHD display', "Integrated Radeon graphics"], inStock: true, description: "A portable all-rounder for programming and everyday productivity. Sample listing." },
  { id: "laptop-2", name: "Vivobook 15", maker: "ASUS", category: "laptop", price: 49990, rating: 4.3, specs: ["Intel Core i5-1235U", "16 GB RAM", "512 GB SSD", '15.6″ FHD display', "Integrated Intel graphics"], inStock: true },
  { id: "laptop-3", name: "Victus 15", maker: "HP", category: "laptop", price: 59990, rating: 4.4, specs: ["AMD Ryzen 5 5600H", "16 GB RAM", "512 GB SSD", "NVIDIA RTX 3050 4 GB", '15.6″ 144 Hz display'], inStock: true, description: "Dedicated graphics for entry-level local machine learning and gaming; heavier than a thin-and-light. Sample listing." },
  { id: "laptop-4", name: "MacBook Air M2", maker: "Apple", category: "laptop", price: 84990, rating: 4.8, specs: ["Apple M2", "16 GB unified memory", "256 GB SSD", '13.6″ Liquid Retina display', "1.24 kg"], inStock: true },
  { id: "phone-1", name: "Galaxy A35 5G", maker: "Samsung", category: "smartphone", price: 24999, rating: 4.4, specs: ["50 MP main camera", "5000 mAh battery", "8 GB RAM", "128 GB storage", "5G"], inStock: true },
  { id: "phone-2", name: "Nord CE4", maker: "OnePlus", category: "smartphone", price: 22999, rating: 4.5, specs: ["Snapdragon 7 Gen 3", "50 MP main camera", "5500 mAh battery", "8 GB RAM", "128 GB storage", "5G"], inStock: true },
  { id: "phone-3", name: "Pixel 8a", maker: "Google", category: "smartphone", price: 37999, rating: 4.6, specs: ["Google Tensor G3", "64 MP main camera", "8 GB RAM", "128 GB storage", "5G"], inStock: true },
  { id: "phone-4", name: "iPhone 15", maker: "Apple", category: "smartphone", price: 59900, rating: 4.7, specs: ["A16 Bionic", "48 MP main camera", "128 GB storage", "USB-C", "5G"], inStock: false },
  { id: "headphones-1", name: "WH-CH720N", maker: "Sony", category: "headphones", price: 7990, rating: 4.5, specs: ["Active noise cancellation", "Up to 35-hour battery", "192 g lightweight", "Bluetooth multipoint"], inStock: true },
  { id: "headphones-2", name: "Rockerz 450", maker: "boAt", category: "headphones", price: 1499, rating: 4.1, specs: ["40 mm drivers", "Up to 15-hour battery", "Wireless and wired", "On-ear design"], inStock: true },
  { id: "watch-1", name: "Watch Fit 3", maker: "Huawei", category: "smartwatch", price: 13999, rating: 4.3, specs: ['1.82″ AMOLED display', "GPS", "Up to 10-day battery", "Heart rate tracking"], inStock: true },
  { id: "watch-2", name: "ColorFit Pro 5", maker: "Noise", category: "smartwatch", price: 3499, rating: 4.2, specs: ['1.85″ AMOLED display', "Bluetooth calling", "Up to 7-day battery", "Activity tracking"], inStock: true },
];
export const catalogue: Product[] = seed.map(p => ({
  ...p, image: `/products/${p.category === "smartphone" ? "phone" : p.category === "smartwatch" ? "watch" : p.category}.svg`,
  demo: true, description: p.description ?? "Illustrative sample listing. Price, rating, specifications and availability are demo data, not a live offer.",
  reason: "Explore this sample product with your voice assistant for a personalized match.",
}));
export function getBrands(doc: SessionDocument): Brand[] {
  return [...brands.map(b => doc.configs.find(c => c.id === b.id) ?? b), ...doc.configs.filter(c => !brands.some(b => b.id === c.id))];
}
export function getBrand(doc: SessionDocument, id: string): Brand {
  const brand = getBrands(doc).find(b => b.id === id);
  if (!brand) throw new HttpError(404, "Brand not found.");
  return brand;
}
export function brandProducts(doc: SessionDocument, id: string): Product[] {
  const brand = getBrand(doc, id);
  if (brand.type === "telecom" || brand.type === "custom") return [];
  return catalogue;
}
