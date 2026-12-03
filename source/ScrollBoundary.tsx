import classNames from 'classnames';
import { ComponentPropsWithRef, FC, ReactNode } from 'react';

export type EdgePosition = 'top' | 'bottom' | 'left' | 'right';

export type TouchHandler = (edge: EdgePosition) => any;

export interface ScrollBoundaryProps
  extends ComponentPropsWithRef<'div'>, Partial<Record<EdgePosition, ReactNode>> {
  onTouch: TouchHandler;
  /** Defaults to a 200px preload margin on each observed edge. */
  rootMargin?: string;
}

const EdgeOrder: EdgePosition[] = ['top', 'right', 'bottom', 'left'];

const touch = (edge: EdgePosition, onTouch: TouchHandler, rootMargin?: string) => {
  let observer: IntersectionObserver | undefined;

  return (node: HTMLElement | null) => {
    if (!node) return observer?.disconnect();

    const anchor = node.parentElement?.parentElement;

    const { overflowX, overflowY } = anchor ? getComputedStyle(anchor) : {};

    const root = `${overflowX}${overflowY}`.match(/auto|scroll/) ? anchor : null;

    const edgeMargins = Array(4).fill('0px');
    edgeMargins[EdgeOrder.indexOf(edge)] = '200px';

    observer = new IntersectionObserver(([{ isIntersecting }]) => isIntersecting && onTouch(edge), {
      root,
      rootMargin: rootMargin ?? edgeMargins.join(' '),
    });
    observer.observe(node);
  };
};

export const ScrollBoundary: FC<ScrollBoundaryProps> = ({
  className,
  onTouch,
  rootMargin,
  top,
  left,
  right,
  bottom,
  children,
  ...props
}) => (
  <div className={classNames('position-relative', className)} {...props}>
    <div className="position-absolute top-0 left-0 w-100" ref={touch('top', onTouch, rootMargin)}>
      {top}
    </div>
    <div className="position-absolute top-0 left-0 h-100" ref={touch('left', onTouch, rootMargin)}>
      {left}
    </div>

    {children}

    <div
      className="position-absolute top-0 right-0 h-100"
      ref={touch('right', onTouch, rootMargin)}
    >
      {right}
    </div>
    <div
      className="position-absolute top-100 left-0 w-100"
      ref={touch('bottom', onTouch, rootMargin)}
    >
      {bottom}
    </div>
  </div>
);

ScrollBoundary.displayName = 'ScrollBoundary';
