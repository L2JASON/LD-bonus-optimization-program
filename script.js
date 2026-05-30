// Background Particles Setup
const canvas = document.getElementById('bg-canvas');
const ctx = canvas.getContext('2d');

let width, height;
let particles = [];

function init() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
    particles = [];
    
    const numParticles = Math.min(Math.floor(window.innerWidth / 15), 100);
    
    for (let i = 0; i < numParticles; i++) {
        particles.push({
            x: Math.random() * width,
            y: Math.random() * height,
            radius: Math.random() * 2 + 1,
            vx: (Math.random() - 0.5) * 0.5,
            vy: (Math.random() - 0.5) * 0.5,
            color: `rgba(${Math.floor(Math.random() * 50 + 50)}, ${Math.floor(Math.random() * 100 + 100)}, 255, ${Math.random() * 0.3 + 0.1})`
        });
    }
}

function animate() {
    requestAnimationFrame(animate);
    ctx.clearRect(0, 0, width, height);
    
    particles.forEach(p => {
        p.x += p.vx;
        p.y += p.vy;
        
        if (p.x < 0 || p.x > width) p.vx *= -1;
        if (p.y < 0 || p.y > height) p.vy *= -1;
        
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.fill();
    });
    
    // Draw connecting lines
    for (let i = 0; i < particles.length; i++) {
        for (let j = i + 1; j < particles.length; j++) {
            const dx = particles[i].x - particles[j].x;
            const dy = particles[i].y - particles[j].y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            
            if (dist < 120) {
                ctx.beginPath();
                ctx.moveTo(particles[i].x, particles[i].y);
                ctx.lineTo(particles[j].x, particles[j].y);
                ctx.strokeStyle = `rgba(139, 92, 246, ${0.1 - dist/1200})`; // Using accent-2 color with low opacity
                ctx.lineWidth = 0.5;
                ctx.stroke();
            }
        }
    }
}

window.addEventListener('resize', init);
init();
animate();

// GSAP Animations
gsap.registerPlugin(ScrollTrigger);

// Phase Cards Animation
gsap.utils.toArray('.phase-card').forEach((card, i) => {
    gsap.from(card, {
        scrollTrigger: {
            trigger: card,
            start: "top 85%",
        },
        y: 50,
        opacity: 0,
        duration: 0.8,
        ease: "power3.out",
        delay: i * 0.2
    });
});

// Data Structure Cards Animation
gsap.from('.ds-card', {
    scrollTrigger: {
        trigger: ".ds-grid",
        start: "top 80%",
    },
    scale: 0.8,
    opacity: 0,
    duration: 0.6,
    stagger: 0.15,
    ease: "back.out(1.7)"
});

// Algorithms Animation
gsap.utils.toArray('.algo-item').forEach((item) => {
    gsap.from(item, {
        scrollTrigger: {
            trigger: item,
            start: "top 80%",
        },
        x: item.classList.contains('reverse') ? 100 : -100,
        opacity: 0,
        duration: 1,
        ease: "power3.out"
    });
});

// Accordion Logic
const accordions = document.querySelectorAll('.accordion-btn');

accordions.forEach(acc => {
    acc.addEventListener('click', function() {
        this.classList.toggle('active');
        const content = this.nextElementSibling;
        const span = this.querySelector('span');
        
        if (content.style.maxHeight) {
            content.style.maxHeight = null;
            span.textContent = '+';
            this.style.background = 'rgba(255,255,255,0.05)';
        } else {
            // Close others
            accordions.forEach(a => {
                a.nextElementSibling.style.maxHeight = null;
                a.querySelector('span').textContent = '+';
                a.style.background = 'rgba(255,255,255,0.05)';
            });
            
            content.style.maxHeight = content.scrollHeight + "px";
            span.textContent = '-';
            this.style.background = 'rgba(59, 130, 246, 0.2)';
        }
    });
});

// Smooth Scroll for anchor links
document.querySelectorAll('a[href^="#"]').forEach(anchor => {
    anchor.addEventListener('click', function (e) {
        e.preventDefault();
        document.querySelector(this.getAttribute('href')).scrollIntoView({
            behavior: 'smooth'
        });
    });
});
