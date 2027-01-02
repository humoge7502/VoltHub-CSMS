import { MarketingNav } from '../../components/marketing-shell';

export default function MarketingLayout({ children }) {
  return (
    <div className="wrap">
      <MarketingNav />
      {children}
    </div>
  );
}
