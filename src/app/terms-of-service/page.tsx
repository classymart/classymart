import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Terms of Service',
  description: 'The terms for using the Classy Mart website and placing orders.',
  alternates: { canonical: '/terms-of-service' },
};

export default function TermsOfServicePage() {
  return (
    <div className="container mx-auto max-w-3xl py-12 px-4 font-sans">
      <h1 className="text-3xl font-heading mb-6 text-soft-white">Terms of Service</h1>
      <div className="space-y-4 text-muted-foreground">
        <p>Last Updated: October 26, 2025</p>
        <h2 className="text-xl font-semibold pt-4 text-soft-white">1. Acceptance of Terms</h2>
        <p>
          By accessing and using the Classy Mart website, you agree to be bound by
          these Terms of Service. If you do not agree with any part of these terms,
          you must not use our services.
        </p>
        <h2 className="text-xl font-semibold pt-4 text-soft-white">2. User Accounts</h2>
        <p>
          You are responsible for maintaining the confidentiality of your account and
          password. You agree to accept responsibility for all activities that occur
          under your account.
        </p>
        <h2 className="text-xl font-semibold pt-4 text-soft-white">3. Orders and Payment</h2>
        <p>
          We reserve the right to refuse or cancel any order for any reason, including
          limitations on quantities available for purchase, inaccuracies, or errors in
          product or pricing information.
        </p>
         <h2 className="text-xl font-semibold pt-4 text-soft-white">4. Limitation of Liability</h2>
        <p>
          Classy Mart will not be liable for any damages that arise from the use of,
          or the inability to use, the materials on this site or the performance of
          the products.
        </p>
      </div>
    </div>
  );
}