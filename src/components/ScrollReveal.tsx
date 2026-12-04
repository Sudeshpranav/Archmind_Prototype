import { type ReactNode, type RefObject, useEffect, useState } from 'react';
import { motion, useInView, useReducedMotion, type Variants } from 'motion/react';

export const REVEAL_EASE = [0.22, 1, 0.36, 1] as const;
export const VIEWPORT_CONFIG = { once: true, amount: 0.18 } as const;

function hasIntersectionObserver(): boolean {
  return typeof window !== 'undefined' && typeof window.IntersectionObserver === 'function';
}

interface ScrollRevealProps {
  children: ReactNode;
  className?: string;
  delay?: number;
  yOffset?: number;
  duration?: number;
}

/**
 * Fades and gently translates content upward once when it enters the viewport.
 * Falls back to immediate visibility when reduced motion or IntersectionObserver is unavailable.
 */
export function ScrollReveal({
  children,
  className,
  delay = 0,
  yOffset = 30,
  duration = 1.2,
}: ScrollRevealProps) {
  const prefersReducedMotion = useReducedMotion();
  const shouldAnimate = !prefersReducedMotion && hasIntersectionObserver();

  return (
    <motion.div
      initial={shouldAnimate ? { opacity: 0, y: yOffset } : false}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={VIEWPORT_CONFIG}
      transition={{ duration, delay, ease: REVEAL_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

interface StaggerContainerProps {
  children: ReactNode;
  className?: string;
  staggerDelay?: number;
  delayChildren?: number;
}

/**
 * Coordinates sequential child reveals once the grid or list enters the viewport.
 */
export function StaggerContainer({
  children,
  className,
  staggerDelay = 0.22,
  delayChildren = 0.05,
}: StaggerContainerProps) {
  const prefersReducedMotion = useReducedMotion();
  const shouldAnimate = !prefersReducedMotion && hasIntersectionObserver();

  const containerVariants: Variants = {
    hidden: {},
    visible: {
      transition: {
        staggerChildren: staggerDelay,
        delayChildren,
      },
    },
  };

  return (
    <motion.div
      variants={containerVariants}
      initial={shouldAnimate ? 'hidden' : false}
      whileInView="visible"
      viewport={VIEWPORT_CONFIG}
      className={className}
    >
      {children}
    </motion.div>
  );
}

interface StaggerItemProps {
  children: ReactNode;
  className?: string;
  yOffset?: number;
  duration?: number;
}

export function StaggerItem({
  children,
  className,
  yOffset = 30,
  duration = 1.0,
}: StaggerItemProps) {
  const itemVariants: Variants = {
    hidden: { opacity: 0, y: yOffset },
    visible: {
      opacity: 1,
      y: 0,
      transition: {
        duration,
        ease: REVEAL_EASE,
      },
    },
  };

  return (
    <motion.div variants={itemVariants} className={className}>
      {children}
    </motion.div>
  );
}

/**
 * Latches to true the first time `ref` enters the viewport (never resets on scroll).
 * Used to trigger chart animations once when first visible without replaying on scroll.
 */
export function useOnceInView(ref: RefObject<Element | null>): boolean {
  const prefersReducedMotion = useReducedMotion();
  const observerAvailable = hasIntersectionObserver();
  const inView = useInView(ref, VIEWPORT_CONFIG);
  const [latched, setLatched] = useState(!observerAvailable || Boolean(prefersReducedMotion));

  useEffect(() => {
    if (inView || !observerAvailable || prefersReducedMotion) {
      setLatched(true);
    }
  }, [inView, observerAvailable, prefersReducedMotion]);

  return latched;
}
