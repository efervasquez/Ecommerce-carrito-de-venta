import React from 'react';
import styles from './Card.module.css';

export interface CardProps extends React.HTMLAttributes<HTMLElement> {
  as?: 'div' | 'section' | 'article';
  children: React.ReactNode;
}

export const Card: React.FC<CardProps> = ({
  as = 'div',
  className,
  children,
  ...props
}) => {
  const Component = as;
  const classes = [styles.card, className].filter(Boolean).join(' ');
  return (
    <Component className={classes} {...props}>
      {children}
    </Component>
  );
};
