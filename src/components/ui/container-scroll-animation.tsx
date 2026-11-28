"use client";
import React, { useRef } from "react";
import { useScroll, useTransform, motion, MotionValue } from "framer-motion";

export const ContainerScroll = ({
  titleComponent,
  children,
  frameless = false,
  compact = false,
}: {
  titleComponent?: string | React.ReactNode;
  children: React.ReactNode;
  frameless?: boolean;
  compact?: boolean;
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: compact ? ["start end", "center center"] : undefined,
  });
  const [isMobile, setIsMobile] = React.useState(false);

  React.useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth <= 768);
    };
    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => {
      window.removeEventListener("resize", checkMobile);
    };
  }, []);

  const scaleDimensions = () => {
    if (compact) return isMobile ? [0.92, 1] : [0.96, 1];
    return isMobile ? [0.7, 0.9] : [1.05, 1];
  };

  const rotate = useTransform(scrollYProgress, [0, 1], compact ? [12, 0] : [20, 0]);
  const scale = useTransform(scrollYProgress, [0, 1], scaleDimensions());
  const translate = useTransform(scrollYProgress, [0, 1], compact ? [0, -24] : [0, -100]);

  return (
    <div
      className={
        compact
          ? "flex items-center justify-center relative py-4 md:py-8"
          : "h-[50rem] md:h-[64rem] flex items-center justify-center relative px-2 pt-20 pb-8 md:px-12 md:pt-28 md:pb-16"
      }
      ref={containerRef}
    >
      <div
        className={compact ? "w-full relative" : "py-6 md:py-16 w-full relative"}
        style={{
          perspective: "1000px",
        }}
      >
        {titleComponent && <Header translate={translate} titleComponent={titleComponent} />}
        <Card rotate={rotate} translate={translate} scale={scale} frameless={frameless}>
          {children}
        </Card>
      </div>
    </div>
  );
};

export const Header = ({
  translate,
  titleComponent,
}: {
  translate: MotionValue<number>;
  titleComponent: string | React.ReactNode;
}) => {
  return (
    <motion.div
      style={{
        translateY: translate,
      }}
      className="div max-w-5xl mx-auto text-center will-change-transform"
    >
      {titleComponent}
    </motion.div>
  );
};

export const Card = ({
  rotate,
  scale,
  children,
  frameless = false,
}: {
  rotate: MotionValue<number>;
  scale: MotionValue<number>;
  translate: MotionValue<number>;
  children: React.ReactNode;
  frameless?: boolean;
}) => {
  if (frameless) {
    return (
      <motion.div
        style={{
          rotateX: rotate,
          scale,
        }}
        className="w-full will-change-transform"
      >
        {children}
      </motion.div>
    );
  }

  return (
    <motion.div
      style={{
        rotateX: rotate,
        scale,
        boxShadow:
          "0 25px 50px -12px rgba(47, 39, 206, 0.25), 0 8px 20px -6px rgba(5, 3, 21, 0.18)",
      }}
      className="max-w-5xl -mt-12 mx-auto h-[30rem] md:h-[40rem] w-full border-4 border-[#6C6C6C] p-2 md:p-6 bg-[#222222] rounded-[30px] will-change-transform"
    >
      <div className="h-full w-full overflow-hidden rounded-2xl bg-[#fbfbfe]">
        {children}
      </div>
    </motion.div>
  );
};
