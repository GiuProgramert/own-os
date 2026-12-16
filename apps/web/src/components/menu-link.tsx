import type { ComponentProps } from 'react';
import { Link } from '@tanstack/react-router';
import type { MenuHref } from '@/lib/app-menu';

interface MenuLinkProps extends Omit<ComponentProps<'a'>, 'href'> {
  href: MenuHref;
  /** Only mark the link as active on this exact page, not on the pages under it. */
  exact?: boolean;
}

/** Link of a menu. The link of the current page gets `data-status="active"`. */
export function MenuLink({ href, exact = false, ...props }: MenuLinkProps) {
  if (href === '#') return <a href="#" {...props} />;
  return <Link to={href} activeOptions={{ exact }} {...props} />;
}
