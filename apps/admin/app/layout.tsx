import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'PACT Admin',
  description: 'Internal PACT review dashboard',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, fontFamily: 'system-ui, sans-serif', background: '#F2EBDD' }}>
        {children}
      </body>
    </html>
  );
}
