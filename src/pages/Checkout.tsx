
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { z } from 'zod';
import { FieldErrors, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { useAuth } from '@/context/AuthContext';
import { useCart } from '@/context/CartContext';
import { createOrder } from '@/services/firebase';
import { toast } from '@/hooks/use-toast';
import Navbar from '@/components/layout/Navbar';
import Footer from '@/components/layout/Footer';
import { CreditCard, CheckCircle2, ArrowLeft } from 'lucide-react';

interface RazorpayResponse {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}

interface PaymentOrderResponse {
  orderId: string;
  amount: number;
  currency: string;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
    };
  }
}

const formSchema = z.object({
  name: z.string().min(3, 'Full name is required'),
  email: z.string().email('Please enter a valid email address'),
});

type FormValues = z.infer<typeof formSchema>;

const Checkout = () => {
  const { currentUser } = useAuth();
  const { items, totalItems, totalPrice, clearCart } = useCart();
  const navigate = useNavigate();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [orderComplete, setOrderComplete] = useState(false);
  const razorpayKeyId = (import.meta.env.VITE_RAZORPAY_KEY_ID ?? '').trim();
  const createOrderApiUrl = (
    import.meta.env.VITE_PAYMENT_CREATE_ORDER_URL ??
    'http://localhost:5000/api/payment/create-order'
  ).trim();
  const verifyPaymentApiUrl = (
    import.meta.env.VITE_PAYMENT_VERIFY_URL ??
    'http://localhost:5000/api/payment/verify'
  ).trim();

  const loadRazorpayScript = async (): Promise<void> => {
    if (window.Razorpay) return;

    await new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error('Failed to load Razorpay SDK'));
      document.body.appendChild(script);
    });
  };

  const createPaymentOrder = async (amountInPaise: number): Promise<PaymentOrderResponse> => {
    const response = await fetch(createOrderApiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        amount: amountInPaise,
        currency: 'INR',
        receipt: `receipt_${Date.now()}`,
        userId: currentUser?.uid,
      }),
    });

    if (!response.ok) {
      let errorMessage = 'Unable to create payment order. Please check backend payment service.';
      try {
        const errorData = await response.json();
        if (errorData?.message) {
          errorMessage = String(errorData.message);
        }
      } catch {
        void response.status;
      }
      throw new Error(errorMessage);
    }

    const data = await response.json();
    if (!data?.orderId || !data?.amount || !data?.currency) {
      throw new Error('Invalid payment order response from server.');
    }

    return {
      orderId: data.orderId,
      amount: data.amount,
      currency: data.currency,
    };
  };

  const openRazorpayCheckout = async (
    order: PaymentOrderResponse,
    values: FormValues
  ): Promise<RazorpayResponse> => {
    if (!razorpayKeyId) {
      throw new Error('Missing VITE_RAZORPAY_KEY_ID. Add your Razorpay key id to .env.');
    }

    await loadRazorpayScript();

    if (!window.Razorpay) {
      throw new Error('Razorpay SDK not available.');
    }

    return new Promise<RazorpayResponse>((resolve, reject) => {
      const razorpay = new window.Razorpay({
        key: razorpayKeyId,
        amount: order.amount,
        currency: order.currency,
        name: 'Smart Basket',
        description: 'Order Payment',
        order_id: order.orderId,
        prefill: {
          name: values.name,
          email: values.email,
        },
        handler: (response: RazorpayResponse) => resolve(response),
        modal: {
          ondismiss: () => reject(new Error('Payment cancelled by user.')),
        },
        theme: {
          color: '#3b82f6',
        },
      });

      razorpay.open();
    });
  };

  const verifyPayment = async (payment: RazorpayResponse): Promise<void> => {
    if (!verifyPaymentApiUrl) return;

    const response = await fetch(verifyPaymentApiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payment),
    });

    if (!response.ok) {
      let errorMessage = 'Payment verification failed on server.';
      try {
        const errorData = await response.json();
        if (errorData?.message) {
          errorMessage = String(errorData.message);
        }
      } catch {
        void response.status;
      }
      throw new Error(errorMessage);
    }
  };
  
  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: '',
      email: currentUser?.email || '',
    },
  });

  const onInvalidSubmit = (errors: FieldErrors<FormValues>) => {
    const firstError = Object.values(errors)[0];
    const message = firstError?.message ? String(firstError.message) : 'Please complete all required fields.';
    toast({
      title: 'Form incomplete',
      description: message,
      variant: 'destructive',
    });
  };
  
  const onSubmit = async (values: FormValues) => {
    if (!currentUser) {
      toast({
        title: 'Authentication required',
        description: 'You must be logged in to complete checkout',
        variant: 'destructive',
      });
      navigate('/login');
      return;
    }
    
    if (items.length === 0) {
      toast({
        title: 'Empty cart',
        description: 'Your cart is empty',
        variant: 'destructive',
      });
      return;
    }
    
    setIsSubmitting(true);
    
    try {
      const finalAmount = totalPrice + totalPrice * 0.07;
      const amountInPaise = Math.round(finalAmount * 100);

      const paymentOrder = await createPaymentOrder(amountInPaise);
      const paymentResult = await openRazorpayCheckout(paymentOrder, values);
      await verifyPayment(paymentResult);
      
      // Create order in Firestore
      await createOrder({
        userId: currentUser.uid,
        products: items.map(item => ({
          id: item.id,
          name: item.name,
          price: item.price,
          quantity: item.quantity
        })),
        total: finalAmount,
        paymentMethod: 'razorpay'
      });
      
      // Show success
      setOrderComplete(true);
      clearCart();
      
      // Reset form
      form.reset();
    } catch (error) {
      console.error('Checkout error:', error);
      const errorMessage = error instanceof Error ? error.message : 'There was an error processing your order';
      toast({
        title: 'Checkout failed',
        description: errorMessage,
        variant: 'destructive',
      });
    } finally {
      setIsSubmitting(false);
    }
  };
  
  if (orderComplete) {
    return (
      <div className="min-h-screen flex flex-col">
        <Navbar />
        
        <div className="flex-1 flex items-center justify-center p-4 bg-gradient-to-b from-background to-secondary/20">
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.5 }}
            className="w-full max-w-md p-8 glass-card rounded-lg shadow-lg text-center"
          >
            <div className="w-20 h-20 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-6">
              <CheckCircle2 size={40} className="text-primary" />
            </div>
            
            <h1 className="text-2xl font-bold mb-4">Order Confirmed!</h1>
            <p className="text-muted-foreground mb-8">
              Thank you for your purchase. Your order has been successfully placed.
            </p>
            
            <div className="space-y-3">
              <Button onClick={() => navigate('/')} className="w-full">
                Return to Home
              </Button>
              <Button variant="outline" onClick={() => navigate('/scanner')} className="w-full">
                Scan More Products
              </Button>
            </div>
          </motion.div>
        </div>
        
        <Footer />
      </div>
    );
  }
  
  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      
      <main className="flex-1 py-8 bg-gradient-to-b from-background to-secondary/20">
        <div className="container px-4 mx-auto">
          <div className="mb-8">
            <Button 
              variant="ghost" 
              size="sm" 
              className="mb-4" 
              onClick={() => navigate('/cart')}
            >
              <ArrowLeft size={16} className="mr-1" /> Back to Cart
            </Button>
            
            <h1 className="text-3xl font-bold">Checkout</h1>
            <p className="text-muted-foreground mt-2">
              Complete your order by filling out the form below
            </p>
          </div>
          
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div className="lg:col-span-2">
              <div className="glass-card p-6 rounded-lg">
                <Form {...form}>
                  <form onSubmit={form.handleSubmit(onSubmit, onInvalidSubmit)} className="space-y-6">
                    <div>
                      <h2 className="text-xl font-semibold mb-4">Customer Information</h2>
                      
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <FormField
                          control={form.control}
                          name="name"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Full Name</FormLabel>
                              <FormControl>
                                <Input 
                                  placeholder="John Doe" 
                                  {...field} 
                                  className="form-input"
                                />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        
                        <FormField
                          control={form.control}
                          name="email"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Email</FormLabel>
                              <FormControl>
                                <Input 
                                  placeholder="your@email.com" 
                                  type="email" 
                                  {...field} 
                                  className="form-input"
                                />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </div>
                    </div>
                    
                    <div className="border-t border-border pt-6">
                      <h2 className="text-xl font-semibold mb-2">Payment</h2>
                      <p className="text-sm text-muted-foreground">
                        You will securely choose UPI / Card / Netbanking / Wallet in the Razorpay payment window.
                      </p>
                    </div>
                    
                    <Button 
                      type="submit" 
                      className="w-full flex items-center justify-center space-x-2" 
                      disabled={isSubmitting || items.length === 0}
                    >
                      {isSubmitting ? (
                        <span>Processing...</span>
                      ) : (
                        <>
                          <CreditCard size={18} />
                          <span>Pay Securely</span>
                        </>
                      )}
                    </Button>
                  </form>
                </Form>
              </div>
            </div>
            
            <div className="lg:col-span-1">
              <div className="glass-card p-6 rounded-lg sticky top-24">
                <h2 className="text-xl font-semibold mb-4">Order Summary</h2>
                
                <div className="space-y-4 mb-6">
                  <div className="max-h-60 overflow-y-auto pr-2">
                    {items.map((item) => (
                      <div key={item.id} className="flex justify-between text-sm py-2 border-b border-border last:border-b-0">
                        <div>
                          <span>{item.name}</span>
                          <span className="text-muted-foreground"> x{item.quantity}</span>
                        </div>
                        <span>₹{(item.price * item.quantity).toFixed(2)}</span>
                      </div>
                    ))}
                  </div>
                  
                  <div className="space-y-3 pt-3">
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">Subtotal</span>
                      <span>₹{totalPrice.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">Tax</span>
                      <span>₹{(totalPrice * 0.07).toFixed(2)}</span>
                    </div>
                    <div className="border-t border-border pt-3 flex justify-between font-medium">
                      <span>Total</span>
                      <span>₹{(totalPrice + totalPrice * 0.07).toFixed(2)}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
      
      <Footer />
    </div>
  );
};

export default Checkout;
