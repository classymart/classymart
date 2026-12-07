import { Suspense } from 'react';
import type { Metadata } from 'next';
import PaymentFailContent from './PaymentFailContent';

export const metadata: Metadata = {
  title: 'Payment Failed',
  robots: { index: false, follow: false },
};

export default function PaymentFailPage() {
  return (
    <Suspense fallback={<div>Loading...</div>}>
      <PaymentFailContent />
    </Suspense>
  );
}