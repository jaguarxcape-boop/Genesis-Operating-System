import React, { useEffect, useRef } from 'react';

const ParticlesCanvas = ({ className = '' }) => {
  const canvasRef = useRef(null);
  const mouseRef = useRef({ x: -1000, y: -1000 });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    const updateSize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    updateSize();

    const particles = [];
    const particleCount = 40;

    class EmberParticle {
      constructor() {
        this.reset();
      }

      reset() {
        this.x = Math.random() * canvas.width;
        this.y = Math.random() * canvas.height;
        this.size = Math.random() * 2 + 1;
        this.speedX = (Math.random() - 0.5) * 0.5;
        this.speedY = Math.random() * -0.8 - 0.2;
        this.opacity = 0;
        this.maxOpacity = Math.random() * 0.5 + 0.2;
        this.fadeSpeed = Math.random() * 0.01 + 0.005;
        this.parallaxFactor = Math.random() * 0.05 + 0.02;
        this.hue = Math.random() < 0.2 ? 45 : 35; // Variation between Imperial and Sunset gold hues
      }

      update(mouseX, mouseY) {
        // Basic movement
        this.x += this.speedX;
        this.y += this.speedY;

        // Mouse Parallax
        const dx = (mouseX - canvas.width / 2) * this.parallaxFactor;
        const dy = (mouseY - canvas.height / 2) * this.parallaxFactor;
        
        // Boundaries
        if (this.y < -10) this.reset();
        if (this.x < -10) this.x = canvas.width + 10;
        if (this.x > canvas.width + 10) this.x = -10;

        // Fading
        if (this.opacity < this.maxOpacity) {
          this.opacity += this.fadeSpeed;
        }
      }

      draw(mouseX, mouseY) {
        const px = this.x + (mouseX - canvas.width / 2) * this.parallaxFactor;
        const py = this.y + (mouseY - canvas.height / 2) * this.parallaxFactor;

        ctx.save();
        ctx.globalAlpha = this.opacity;
        
        // Core Ember
        ctx.beginPath();
        ctx.arc(px, py, this.size, 0, Math.PI * 2);
        ctx.fillStyle = `hsl(${this.hue}, 90%, 70%)`;
        
        // Aura Glow
        ctx.shadowColor = `hsl(${this.hue}, 90%, 50%)`;
        ctx.shadowBlur = this.size * 6;
        
        ctx.fill();
        ctx.restore();
      }
    }

    for (let i = 0; i < particleCount; i++) {
      particles.push(new EmberParticle());
    }

    const animate = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const { x, y } = mouseRef.current;
      
      particles.forEach(particle => {
        particle.update(x, y);
        particle.draw(x, y);
      });
      requestAnimationFrame(animate);
    };

    animate();

    const handleMouseMove = (e) => {
      mouseRef.current = { x: e.clientX, y: e.clientY };
    };

    window.addEventListener('resize', updateSize);
    window.addEventListener('mousemove', handleMouseMove);

    return () => {
      window.removeEventListener('resize', updateSize);
      window.removeEventListener('mousemove', handleMouseMove);
    };
  }, []);

  return (
    <canvas 
      ref={canvasRef} 
      className={`u-fixed u-inset-0 u-z-neg-1 u-pointer-events-none u-opacity-60 ${className}`}
    />
  );
};

export default ParticlesCanvas;

