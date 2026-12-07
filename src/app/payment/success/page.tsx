import { Suspense } from 'react';
import type { Metadata } from 'next';
import PaymentSuccessContent from './PaymentSuccessContent';

export const metadata: Metadata = {
  title: 'Order Confirmed',
  robots: { index: false, follow: false },
};

export default function PaymentSuccessPage() {
  return (
    <Suspense fallback={<div>Loading...</div>}>
      <PaymentSuccessContent />
    </Suspense>
  );
}