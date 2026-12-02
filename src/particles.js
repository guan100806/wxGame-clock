/**
 * 轻量粒子与飘字特效系统：彩带烟花、星星爆发、道具微调飘字
 */

const CONFETTI_COLORS = ['#FF6B6B', '#FFD166', '#4ECDC4', '#5AA9FF', '#9B82FF', '#FF85A1'];

export class ParticleSystem {
  constructor() {
    this.particles = [];
    this.popups = [];
  }

  clear() {
    this.particles = [];
    this.popups = [];
  }

  burstConfetti(x, y, count = 42) {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const speed = 90 + Math.random() * 210;
      this.particles.push({
        kind: i % 3 === 0 ? 'star' : 'rect',
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 90,
        gravity: 340,
        size: 5 + Math.random() * 5,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 9,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        life: 0,
        maxLife: 1.0 + Math.random() * 0.7
      });
    }
  }

  burstSparkles(x, y, color = '#FFD166', count = 14) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 45 + Math.random() * 95;
      this.particles.push({
        kind: 'star',
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 20,
        gravity: 80,
        size: 4 + Math.random() * 4,
        rot: Math.random() * Math.PI,
        vrot: (Math.random() - 0.5) * 6,
        color,
        life: 0,
        maxLife: 0.55 + Math.random() * 0.35
      });
    }
  }

  addPopup(x, y, text, color = '#FF6B6B', fontSize = 20) {
    this.popups.push({
      x,
      y,
      text,
      color,
      fontSize,
      life: 0,
      maxLife: 0.95
    });
  }

  update(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vrot * dt;
    }

    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.life += dt;
      if (pop.life >= pop.maxLife) {
        this.popups.splice(i, 1);
        continue;
      }
      pop.y -= 48 * dt;
    }
  }

  render(ctx) {
    // 粒子绘制
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      const alpha = Math.max(0, 1 - p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;

      if (p.kind === 'star') {
        this._drawMiniStar(ctx, 0, 0, p.size);
      } else {
        ctx.fillRect(-p.size * 0.6, -p.size * 0.35, p.size * 1.2, p.size * 0.7);
      }
      ctx.restore();
    }

    // 飘字绘制
    for (let i = 0; i < this.popups.length; i++) {
      const pop = this.popups[i];
      const t = pop.life / pop.maxLife;
      const alpha = t < 0.7 ? 1 : Math.max(0, (1 - t) / 0.3);
      const scale = t < 0.15 ? 0.8 + (t / 0.15) * 0.3 : 1.0;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(pop.x, pop.y);
      ctx.scale(scale, scale);
      ctx.font = `700 ${pop.fontSize}px -apple-system, "PingFang SC", "Helvetica Neue", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#FFFFFF';
      ctx.strokeText(pop.text, 0, 0);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, 0, 0);
      ctx.restore();
    }
  }

  _drawMiniStar(ctx, cx, cy, r) {
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const outer = (i * 2 * Math.PI) / 5 - Math.PI / 2;
      const inner = outer + Math.PI / 5;
      const ox = cx + Math.cos(outer) * r;
      const oy = cy + Math.sin(outer) * r;
      const ix = cx + Math.cos(inner) * (r * 0.45);
      const iy = cy + Math.sin(inner) * (r * 0.45);
      if (i === 0) ctx.moveTo(ox, oy);
      else ctx.lineTo(ox, oy);
      ctx.lineTo(ix, iy);
    }
    ctx.closePath();
    ctx.fill();
  }
}
