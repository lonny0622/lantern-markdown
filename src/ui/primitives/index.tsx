import type { ComponentProps } from 'react';

import './primitives.css';

type ButtonProps = ComponentProps<'button'> & {
  variant?: 'plain' | 'primary' | 'outline';
};

export function Button({ variant = 'plain', className, ...props }: ButtonProps) {
  const classes = ['button', `button--${variant}`, className].filter(Boolean).join(' ');
  return <button type="button" className={classes} {...props} />;
}

export function TextInput({ className, ...props }: ComponentProps<'input'>) {
  return (
    <input type="text" className={['text-input', className].filter(Boolean).join(' ')} {...props} />
  );
}

type NoticeProps = ComponentProps<'div'> & { kind?: 'info' | 'error' };

export function Notice({ kind = 'info', className, ...props }: NoticeProps) {
  const classes = ['notice', `notice--${kind}`, className].filter(Boolean).join(' ');
  return <div role={kind === 'error' ? 'alert' : undefined} className={classes} {...props} />;
}
