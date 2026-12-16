import { canUseDisplayFont } from './displayFont';
import { cn } from './cn';
import { wordmarkPath } from './wordmarkPath';

// Semantic heading level is chosen by the caller, independently of visual role.
// Unsupported copy falls back as a whole, avoiding a visibly mixed alphabet.
export function DisplayText({ as: Tag = 'h2', variant = 'display', children, className = '', ...props }) {
  const role = variant === 'celebration' ? 'type-celebration' : 'type-display';
  return <Tag {...props} className={cn(canUseDisplayFont(children) ? `${role} settlehex-ui-display` : 'type-page', className)}>{children}</Tag>;
}

export function BrandWordmark() {
  return (
    <svg className="settlehex-ui-wordmark" role="img" aria-label="SettleHex"
      width="4.943em" height="1em" viewBox="0 -55 4943 1000" fill="currentColor">
      <path d={wordmarkPath} />
    </svg>
  );
}
