export interface OrderItem {
  id: string;
  productId: string;
  productName: string;
  size: string;
  price: number;
  quantity: number;
  img: string;
}

export type OrderStatus = 'PENDING' | 'PACKING' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED';
export type PaymentStatus = 'PAID' | 'PENDING' | 'REFUNDED';
export type PaymentMethod = 'UPI' | 'Card' | 'NetBanking' | 'COD';

export interface ShippingLabelData {
  awbNumber: string;
  courierName: string;
  serviceType: string;
  routingCode: string;
  weightKg: number;
  dimensionsCm: string;
  generatedAt: string;
  dispatchHub: {
    name: string;
    address: string;
    city: string;
    state: string;
    pincode: string;
  };
}

export interface Order {
  id: string;
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingAddress: {
    street: string;
    city: string;
    state: string;
    pincode: string;
  };
  items: OrderItem[];
  subtotal: number;
  discount: number;
  shippingFee: number;
  totalAmount: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  orderStatus: OrderStatus;
  createdAt: string;
  estimatedDelivery?: string;
  shippingLabel?: ShippingLabelData;
  cancellationReason?: string;
  awbCode?: string;
  courierName?: string;
  trackingUrl?: string;
}

