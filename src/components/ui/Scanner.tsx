import React, { useState, useEffect } from 'react';
import { Scanner as QrScanner } from '@yudiel/react-qr-scanner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { getProductByCode, Product } from '@/services/firebase/products';
import { useCart } from '@/context/CartContext';
import { toast } from '@/hooks/use-toast';
import { Camera, CameraOff, X } from 'lucide-react';

interface ScannerProps {
  // If you want to pass a callback when a product is scanned
  onScan?: (productData: Product) => void;
}

const Scanner: React.FC<ScannerProps> = ({ onScan }) => {
  const [scanning, setScanning] = useState<boolean>(false);
  const [scannedProduct, setScannedProduct] = useState<Product | null>(null);
  const [lastScannedCode, setLastScannedCode] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const { addItem } = useCart();

  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (lastScannedCode) {
      // Clear the last scanned code after 3 seconds to allow re-scanning
      timer = setTimeout(() => {
        setLastScannedCode(null);
      }, 3000);
    }
    return () => {
      if (timer) clearTimeout(timer);
    };
  }, [lastScannedCode]);

  /**
   * Called whenever the QR code is successfully scanned.
   * `result` is the raw text from the QR code.
   * In this case, it's just the product code string (e.g. 'Diarymilk001')
   */
  const handleScan = async (detectedCodes: Array<{ rawValue: string }>) => {
    if (detectedCodes.length > 0 && !isProcessing) {
      // 'result' is now just the product code string directly
      // e.g. 'Diarymilk001'

      try {
        const firstDetectedCode = detectedCodes[0]?.rawValue;
        if (!firstDetectedCode) {
          return;
        }

        // The result is the product code directly (no JSON parsing needed)
        const scannedCode = firstDetectedCode.trim();

        if (!scannedCode) {
          throw new Error("Scanned code is empty");
        }

        // Prevent re-processing if it's the same code
        if (scannedCode !== lastScannedCode) {
          setIsProcessing(true);
          setLastScannedCode(scannedCode);

          // Look up the product by code in your database
          const productData = await getProductByCode(scannedCode);

          if (productData) {
            // Set the scanned product to display it
            setScannedProduct(productData);
            
            // Add to cart
            addItem({
              id: productData.id,
              name: productData.name,
              price: productData.price,
              code: productData.code,
              quantity: 1,
              imageUrl: productData.imageUrl
            });
            
            // Call the callback if provided
            if (onScan) {
              onScan(productData);
            }
          } else {
            // No product matched the scanned code
            toast({
              title: 'Product not found',
              description: `No product found for code: ${scannedCode}`,
              variant: 'destructive'
            });
          }
        }
      } catch (error) {
        // Error fetching product
        console.error('Error fetching product:', error);
        toast({
          title: 'Scanning error',
          description: 'Failed to fetch product details',
          variant: 'destructive'
        });
      } finally {
        setIsProcessing(false);
      }
    }
  };

  /**
   * Called when there's an error accessing the camera or scanning.
   */
  const handleError = (error: unknown) => {
    console.error('QR Scanner error:', error);
    toast({
      title: 'Scanner error',
      description: 'Failed to access camera. Please check permissions.',
      variant: 'destructive'
    });
    setScanning(false);
  };

  /**
   * Toggles the scanning state on/off.
   */
  const toggleScanner = () => {
    setScanning(prev => !prev);
  };

  /**
   * Closes the scanned product display
   */
  const closeScannedProduct = () => {
    setScannedProduct(null);
  };

  return (
    <div className="w-full max-w-md mx-auto space-y-4">
      <Button
        onClick={toggleScanner}
        className="w-full"
        variant={scanning ? 'outline' : 'default'}
      >
        {scanning ? (
          <>
            <CameraOff className="mr-2 h-4 w-4" /> Stop Scanner
          </>
        ) : (
          <>
            <Camera className="mr-2 h-4 w-4" /> Start Scanner
          </>
        )}
      </Button>

      {scanning && (
        <div className="relative overflow-hidden rounded-lg bg-background border shadow-sm">
          <div className="animate-fade-in">
            <QrScanner
              scanDelay={300}
              onError={handleError}
              onScan={handleScan}
              constraints={{ facingMode: 'environment' }}
              styles={{
                container: { width: '100%' },
                video: { width: '100%', height: '100%', aspectRatio: '1 / 1' }
              }}
            />
          </div>

          {/* Decorative scanning overlay */}
          <div className="absolute inset-0 pointer-events-none border-4 border-primary/30 rounded-lg">
            <div className="absolute top-0 left-0 w-16 h-16 border-t-4 border-l-4 border-primary rounded-tl-lg"></div>
            <div className="absolute top-0 right-0 w-16 h-16 border-t-4 border-r-4 border-primary rounded-tr-lg"></div>
            <div className="absolute bottom-0 left-0 w-16 h-16 border-b-4 border-l-4 border-primary rounded-bl-lg"></div>
            <div className="absolute bottom-0 right-0 w-16 h-16 border-b-4 border-r-4 border-primary rounded-br-lg"></div>
          </div>

          {/* Loading spinner when processing the scanned code */}
          {isProcessing && (
            <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
              <div className="animate-spin-slow w-12 h-12 border-4 border-primary border-t-transparent rounded-full"></div>
            </div>
          )}
        </div>
      )}

      {/* Display scanned product */}
      {scannedProduct && (
        <Card className="border-green-200 bg-green-50">
          <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-2">
            <CardTitle className="text-green-900">Product Scanned</CardTitle>
            <Button
              variant="ghost"
              size="sm"
              onClick={closeScannedProduct}
              className="h-6 w-6 p-0"
            >
              <X className="h-4 w-4" />
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {scannedProduct.imageUrl && (
              <img
                src={scannedProduct.imageUrl}
                alt={scannedProduct.name}
                className="w-full h-40 object-cover rounded-md"
              />
            )}
            <div>
              <p className="font-semibold text-lg text-green-900">{scannedProduct.name}</p>
              <p className="text-sm text-green-700">Code: {scannedProduct.code}</p>
              <p className="text-lg font-bold text-green-900 mt-2">
                ₹{scannedProduct.price?.toFixed(2)}
              </p>
            </div>
            {scannedProduct.description && (
              <p className="text-sm text-green-800">{scannedProduct.description}</p>
            )}
            <p className="text-sm text-green-700 font-medium">✓ Added to cart</p>
          </CardContent>
        </Card>
      )}

      <p className="text-sm text-muted-foreground text-center">
        {scanning
          ? 'Position a barcode or QR code within the scanner frame'
          : 'Click the button above to start scanning products'}
      </p>
    </div>
  );
};

export default Scanner;
