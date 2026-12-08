import type { z } from "zod";
import type {
  CreateConversationResponse, ListBrandsResponseItem, ListProductsResponseItem,
  GetCartResponse, PrepareCheckoutResponse, ConfirmCheckoutResponse, GetAnalyticsResponse,
} from "@workspace/api-zod";

export type Brand = z.infer<typeof ListBrandsResponseItem>;
export type Product = z.infer<typeof ListProductsResponseItem>;
export type Conversation = z.infer<typeof CreateConversationResponse>;
export type Cart = z.infer<typeof GetCartResponse>;
export type Checkout = z.infer<typeof PrepareCheckoutResponse>;
export type Order = z.infer<typeof ConfirmCheckoutResponse>;
export type Activity = z.infer<typeof GetAnalyticsResponse>["activity"][number];
export type SessionDocument = {
  conversations: Conversation[];
  carts: Record<string, Record<string, number>>;
  orders: Order[];
  checkouts: Checkout[];
  configs: Brand[];
  activity: Activity[];
  tickets: { id: string; brandId: string; message: string; createdAt: string }[];
};
export const emptySession = (): SessionDocument => ({
  conversations: [], carts: {}, orders: [], checkouts: [],
  configs: [], activity: [], tickets: [],
});
