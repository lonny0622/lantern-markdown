import type { ComponentProps } from 'react';

import { Icon, type IconName } from './icon';
import './primitives.css';

export { Icon } from './icon';
export { Disclosure } from './disclosure';
export { useModalDialog } from './modal';

type ButtonProps = ComponentProps<'button'> & {
  variant?: 'plain' | 'primary' | 'outline';
};

export function Button({ variant = 'plain', className, ...props }: ButtonProps) {
  const classes = ['button', `button--${variant}`, className].filter(Boolean).join(' ');
  return <button type="button" className={classes} {...props} />;
}

type IconButtonProps = Omit<ButtonProps, 'children' | 'aria-label'> & {
  icon: IconName;
  label: string;
};

export function IconButton({ icon, label, className, ...props }: IconButtonProps) {
  return (
    <Button
      className={['icon-button', className].filter(Boolean).join(' ')}
      aria-label={label}
      title={label}
      {...props}
    >
      <Icon name={icon} />
    </Button>
  );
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
