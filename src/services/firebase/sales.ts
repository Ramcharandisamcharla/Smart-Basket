import { 
  collection, 
  query, 
  where, 
  getDocs, 
  addDoc, 
  Timestamp
} from 'firebase/firestore';
import { db } from './config';

export interface SalesRecord {
  id?: string;
  userId: string;
  items: Array<{
    id: string;
    name: string;
    price: number;
    quantity: number;
  }>;
  totalAmount: number;
  paymentMethod?: string;
  timestamp: Timestamp | Date;
  hour?: number;
  date?: string;
}

export interface SalesAnalytics {
  totalSales: number;
  totalRevenue: number;
  averageOrderValue: number;
  mostScannedProducts: Array<{
    productId: string;
    productName: string;
    scanCount: number;
    revenue: number;
  }>;
  hourlyAnalytics: Array<{
    hour: number;
    salesCount: number;
    revenue: number;
  }>;
  dailyAnalytics: Array<{
    date: string;
    salesCount: number;
    revenue: number;
  }>;
  weeklyAnalytics: Array<{
    week: string;
    salesCount: number;
    revenue: number;
  }>;
  peakHours: Array<{
    hour: number;
    salesCount: number;
  }>;
  trafficAnalytics: {
    totalTransactions: number;
    uniqueUsers: number;
    averageTransactionValue: number;
  };
}

// Record a sale
export const recordSale = async (saleData: SalesRecord): Promise<string> => {
  try {
    const docRef = await addDoc(collection(db, 'sales'), {
      ...saleData,
      timestamp: Timestamp.now(),
      hour: new Date().getHours(),
      date: new Date().toISOString().split('T')[0],
    });
    return docRef.id;
  } catch (error) {
    console.error('Error recording sale:', error);
    throw error;
  }
};

// Get sales for a specific date range
export const getSalesByDateRange = async (startDate: Date, endDate: Date): Promise<SalesRecord[]> => {
  const startTimestamp = Timestamp.fromDate(startDate);
  const endTimestamp = Timestamp.fromDate(endDate);

  const getFromOrders = async (): Promise<SalesRecord[]> => {
    type OrderProductRaw = {
      id?: string;
      code?: string;
      name?: string;
      price?: number;
      quantity?: number;
    };

    type OrderDocRaw = {
      userId?: string;
      products?: OrderProductRaw[];
      total?: number;
      paymentMethod?: string;
      createdAt?: Timestamp;
    };

    const q = query(
      collection(db, 'orders'),
      where('createdAt', '>=', startTimestamp),
      where('createdAt', '<=', endTimestamp)
    );

    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map((docSnap) => {
      const data = docSnap.data() as OrderDocRaw;
      const orderProducts = Array.isArray(data.products) ? data.products : [];

      return {
        id: docSnap.id,
        userId: String(data.userId || 'unknown'),
        items: orderProducts.map((item: OrderProductRaw, index: number) => ({
          id: String(item?.id || item?.code || `${docSnap.id}-${index}`),
          name: String(item?.name || 'Unknown Product'),
          price: Number(item?.price || 0),
          quantity: Number(item?.quantity || 0),
        })),
        totalAmount: Number(data.total || 0),
        paymentMethod: String(data.paymentMethod || 'unknown'),
        timestamp: data.createdAt || Timestamp.now(),
      } as SalesRecord;
    });
  };

  try {
    const q = query(
      collection(db, 'sales'),
      where('timestamp', '>=', startTimestamp),
      where('timestamp', '<=', endTimestamp)
    );

    const querySnapshot = await getDocs(q);
    const salesRecords = querySnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    } as SalesRecord));

    if (salesRecords.length > 0) {
      return salesRecords;
    }

    return await getFromOrders();
  } catch (error) {
    console.warn('Falling back to orders collection for sales analytics:', error);
    return await getFromOrders();
  }
};

// Get hourly analytics
export const getHourlyAnalytics = async (date: string): Promise<Array<{ hour: number; salesCount: number; revenue: number }>> => {
  try {
    const startOfDay = new Date(date);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(date);
    endOfDay.setHours(23, 59, 59, 999);

    const sales = await getSalesByDateRange(startOfDay, endOfDay);

    const hourlyData: { [key: number]: { salesCount: number; revenue: number } } = {};
    for (let i = 0; i < 24; i++) {
      hourlyData[i] = { salesCount: 0, revenue: 0 };
    }

    sales.forEach(sale => {
      const hour = new Date(sale.timestamp instanceof Timestamp ? sale.timestamp.toDate() : sale.timestamp).getHours();
      hourlyData[hour].salesCount += 1;
      hourlyData[hour].revenue += sale.totalAmount;
    });

    return Object.entries(hourlyData).map(([hour, data]) => ({
      hour: parseInt(hour),
      ...data,
    }));
  } catch (error) {
    console.error('Error calculating hourly analytics:', error);
    throw error;
  }
};

// Get daily analytics for the last 7 days
export const getDailyAnalytics = async (): Promise<Array<{ date: string; salesCount: number; revenue: number }>> => {
  try {
    const dailyData: { [key: string]: { salesCount: number; revenue: number } } = {};

    for (let i = 6; i >= 0; i--) {
      const date = new Date();
      date.setDate(date.getDate() - i);
      const dateStr = date.toISOString().split('T')[0];
      dailyData[dateStr] = { salesCount: 0, revenue: 0 };
    }

    const endDate = new Date();
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - 6);

    const sales = await getSalesByDateRange(startDate, endDate);

    sales.forEach(sale => {
      const date = new Date(sale.timestamp instanceof Timestamp ? sale.timestamp.toDate() : sale.timestamp)
        .toISOString()
        .split('T')[0];
      if (dailyData[date]) {
        dailyData[date].salesCount += 1;
        dailyData[date].revenue += sale.totalAmount;
      }
    });

    return Object.entries(dailyData).map(([date, data]) => ({
      date,
      ...data,
    }));
  } catch (error) {
    console.error('Error calculating daily analytics:', error);
    throw error;
  }
};

// Get most scanned products
export const getMostScannedProducts = async (days: number = 7): Promise<Array<{ productId: string; productName: string; scanCount: number; revenue: number }>> => {
  try {
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const sales = await getSalesByDateRange(startDate, new Date());

    const productMap: {
      [key: string]: { productName: string; scanCount: number; revenue: number };
    } = {};

    sales.forEach(sale => {
      sale.items.forEach(item => {
        if (!productMap[item.id]) {
          productMap[item.id] = {
            productName: item.name,
            scanCount: 0,
            revenue: 0,
          };
        }
        productMap[item.id].scanCount += item.quantity;
        productMap[item.id].revenue += item.price * item.quantity;
      });
    });

    return Object.entries(productMap)
      .map(([productId, data]) => ({
        productId,
        ...data,
      }))
      .sort((a, b) => b.scanCount - a.scanCount)
      .slice(0, 10);
  } catch (error) {
    console.error('Error fetching most scanned products:', error);
    throw error;
  }
};

// Get peak shopping hours
export const getPeakHours = async (days: number = 7): Promise<Array<{ hour: number; salesCount: number }>> => {
  try {
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const sales = await getSalesByDateRange(startDate, new Date());

    const hourlyData: { [key: number]: number } = {};
    for (let i = 0; i < 24; i++) {
      hourlyData[i] = 0;
    }

    sales.forEach(sale => {
      const hour = new Date(sale.timestamp instanceof Timestamp ? sale.timestamp.toDate() : sale.timestamp).getHours();
      hourlyData[hour] += 1;
    });

    return Object.entries(hourlyData)
      .map(([hour, salesCount]) => ({
        hour: parseInt(hour),
        salesCount,
      }))
      .sort((a, b) => b.salesCount - a.salesCount);
  } catch (error) {
    console.error('Error calculating peak hours:', error);
    throw error;
  }
};

// Get comprehensive sales analytics
export const getSalesAnalytics = async (): Promise<SalesAnalytics> => {
  try {
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - 7);

    const sales = await getSalesByDateRange(startDate, new Date());

    const totalSales = sales.length;
    const totalRevenue = sales.reduce((sum, sale) => sum + sale.totalAmount, 0);
    const averageOrderValue = totalSales > 0 ? totalRevenue / totalSales : 0;

    const [mostScannedProducts, hourlyAnalytics, dailyAnalytics, peakHours] = await Promise.all([
      getMostScannedProducts(7),
      getHourlyAnalytics(new Date().toISOString().split('T')[0]),
      getDailyAnalytics(),
      getPeakHours(7),
    ]);

    const uniqueUsers = new Set(sales.map(s => s.userId)).size;

    return {
      totalSales,
      totalRevenue,
      averageOrderValue,
      mostScannedProducts,
      hourlyAnalytics,
      dailyAnalytics,
      weeklyAnalytics: dailyAnalytics.map(item => ({
        week: item.date,
        salesCount: item.salesCount,
        revenue: item.revenue
      })),
      peakHours: peakHours.slice(0, 5),
      trafficAnalytics: {
        totalTransactions: totalSales,
        uniqueUsers,
        averageTransactionValue: averageOrderValue,
      },
    };
  } catch (error) {
    console.error('Error fetching sales analytics:', error);
    throw error;
  }
};
