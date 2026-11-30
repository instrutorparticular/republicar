/*
 * REPUBLICAR | ADS
 * Feed vertical com ofertas por tempo + loop infinito.
 * Loop real: [V1] [V2] [CloneV1 sem vídeo]
 * - Clone não carrega vídeo (evita baixar 2x e travar).
 * - play() só depois de canplay (evita tela preta).
 * - Cache-bust no config.json (evita produto fantasma).
 *
 * [CORRIGIDO] Loop dispara ANTES do clone aparecer (evita tela preta no celular)
 * [CORRIGIDO] IntersectionObserver no clone como fallback do scroll
 * [CORRIGIDO] overscroll-behavior no feed (evita puxar além do fim)
 */

const feed = document.getElementById("feed");
const template = document.getElementById("videoTemplate");

/* =========================================================
   TOAST + COMPARTILHAR
   ========================================================= */
async function compartilharSite() {
    const dados = {
        title: document.title,
        text: "Olha esse vídeo!",
        url: window.location.href
    };

    if (navigator.share) {
        try { await navigator.share(dados); return; }
        catch (err) { if (err.name === "AbortError") return; }
    }

    try {
        await navigator.clipboard.writeText(window.location.href);
        mostrarToast("Link copiado!");
    } catch {
        mostrarToast("Copie o link: " + window.location.href);
    }
}

function mostrarToast(msg) {
    document.querySelectorAll(".toast").forEach(t => t.remove());
    const toast = document.createElement("div");
    toast.className = "toast";
    toast.textContent = msg;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 2500);
}

/* =========================================================
   CRIA SLIDE
   ========================================================= */
function criarSlide(videoConfig, opcoes = {}) {
    const clone = template.content.cloneNode(true);
    const slide = clone.querySelector(".video-slide");
    const video = clone.querySelector(".video-player");

    // Clone não carrega vídeo — é só um espaço para o swipe
    if (opcoes.semVideo) {
        video.removeAttribute("src");
        video.preload = "none";
        // [CORRIGIDO] fundo preto explícito (evita "branco" em alguns aparelhos)
        video.style.background = "#000";
        slide.style.background = "#000";
    } else {
        video.src = videoConfig.video;
        video.preload = "auto";
    }

    const estado = {
        ofertaAtual: null,
        ofertasFechadas: new Set(),
        visivel: false
    };

    const popup     = clone.querySelector(".offer-popup");
    const closeBtn  = clone.querySelector(".close-button");
    const pImage    = clone.querySelector(".product-image");
    const pName     = clone.querySelector(".product-name");
    const pDesc     = clone.querySelector(".product-description");
    const pPrice    = clone.querySelector(".product-price");
    const buyBtn    = clone.querySelector(".buy-button");

    closeBtn.addEventListener("click", () => {
        if (estado.ofertaAtual) {
            estado.ofertasFechadas.add(estado.ofertaAtual.segundo + "|" + estado.ofertaAtual.nome);
        }
        estado.ofertaAtual = null;
        popup.classList.remove("active");
    });

    function mostrarOferta(oferta) {
        estado.ofertaAtual = oferta;
        pName.textContent  = oferta.nome;
        pDesc.textContent  = oferta.descricao;
        pPrice.textContent = oferta.preco;
        pImage.src         = oferta.imagem;
        pImage.alt         = oferta.nome;
        buyBtn.href        = oferta.link;
        popup.classList.add("active");
    }

    function fecharPopup() {
        estado.ofertaAtual = null;
        popup.classList.remove("active");
    }

    function verificarOfertas() {
        if (!estado.visivel || video.paused) return;

        const ofertas = videoConfig.ofertas || [];
        if (!ofertas.length) return;

        const tempo = video.currentTime;
        const oferta = ofertas.find(o =>
            tempo >= o.segundo &&
            tempo <  (o.segundo + o.duracao) &&
            !estado.ofertasFechadas.has(o.segundo + "|" + o.nome)
        );

        if (oferta) {
            if (estado.ofertaAtual !== oferta) mostrarOferta(oferta);
        } else if (estado.ofertaAtual) {
            fecharPopup();
        }
    }

    if (!opcoes.semVideo) {
        video.addEventListener("timeupdate", verificarOfertas);
        video.addEventListener("seeked", verificarOfertas);
        video.addEventListener("error", () => console.error("Erro no vídeo:", videoConfig.video));
    }

    clone.querySelector(".share-btn").addEventListener("click", compartilharSite);

    const soundBtn  = clone.querySelector(".sound-btn");
    const iconMuted = soundBtn.querySelector(".icon-muted");
    const iconSound = soundBtn.querySelector(".icon-sound");

    soundBtn.addEventListener("click", () => {
        if (opcoes.semVideo) return;
        video.muted = !video.muted;
        iconMuted.style.display = video.muted ? "block" : "none";
        iconSound.style.display = video.muted ? "none"  : "block";
    });
    iconMuted.style.display = "block";
    iconSound.style.display = "none";

    const observer = new IntersectionObserver(entries => {
        entries.forEach(entry => {
            if (entry.isIntersecting && entry.intersectionRatio > 0.6) {
                if (!estado.visivel) {
                    video.currentTime = 0;
                    estado.ofertasFechadas.clear();
                    fecharPopup();
                }
                estado.visivel = true;

                // Clone não toca
                if (opcoes.semVideo) {
                    feed.classList.remove("scrolled");
                    return;
                }

                // Só toca quando o vídeo estiver pronto
                if (video.readyState >= 3) {
                    video.play().catch(() => {});
                } else {
                    const tentar = () => {
                        if (estado.visivel) video.play().catch(() => {});
                        video.removeEventListener("canplay", tentar);
                    };
                    video.addEventListener("canplay", tentar);
                }

                feed.classList.remove("scrolled");
            } else {
                estado.visivel = false;
                if (!opcoes.semVideo) video.pause();
                fecharPopup();
            }
        });
    }, { threshold: [0, 0.6, 1] });
    observer.observe(slide);

    return slide;
}

/* =========================================================
   CARREGA config.json (com cache-bust)
   ========================================================= */
async function carregarConfig() {
    try {
        const resp = await fetch("config.json?v=" + Date.now(), { cache: "no-store" });
        if (!resp.ok) throw new Error("HTTP " + resp.status);
        return await resp.json();
    } catch (err) {
        console.error("[config] falha ao carregar config.json:", err.message);
        return null;
    }
}

/* =========================================================
   INICIALIZA
   ========================================================= */
async function iniciar() {
    const config = await carregarConfig();

    if (!config || !Array.isArray(config.videos) || config.videos.length === 0) {
        feed.innerHTML = `
            <div style="color:#fff;padding:24px;text-align:center;font-family:Arial;line-height:1.5;">
                <h2>Erro ao carregar vídeos</h2>
                <p>Verifique se <code>config.json</code> existe na mesma pasta.</p>
            </div>`;
        return;
    }

    // [CORRIGIDO] evita "puxar" além do fim no celular (iOS/Android)
    feed.style.overscrollBehaviorY = "contain";
    document.documentElement.style.overscrollBehaviorY = "none";
    document.body.style.overscrollBehaviorY = "none";

    // Slides reais
    config.videos.forEach(cfg => feed.appendChild(criarSlide(cfg)));

    // Clone do primeiro (sem vídeo)
    let clonePrimeiro = null;
    if (config.videos.length > 1) {
        clonePrimeiro = criarSlide(config.videos[0], { semVideo: true });
        clonePrimeiro.classList.add("clone-primeiro");
        clonePrimeiro.dataset.tipo = "clone";
        clonePrimeiro.dataset.cloneDoPrimeiro = "true";
        feed.appendChild(clonePrimeiro);
    }

    // Loop
    let saltando = false;
    function saltarParaPrimeiro() {
        if (saltando) return;
        saltando = true;

        feed.style.scrollSnapType = "none";
        feed.style.scrollBehavior = "auto";
        feed.scrollTo({ top: 0, behavior: "instant" });

        requestAnimationFrame(() => {
            requestAnimationFrame(() => {
                feed.style.scrollSnapType = "";
                feed.style.scrollBehavior = "";
                setTimeout(() => { saltando = false; }, 150);
            });
        });
    }

    // [CORRIGIDO] Salta ANTES do clone aparecer (0.95 em vez de 0.5)
    feed.addEventListener("scroll", () => {
        if (saltando || !clonePrimeiro) return;

        const cloneTop = clonePrimeiro.offsetTop;
        const alturaTela = feed.clientHeight;
        const scrollAtual = feed.scrollTop;

        if (scrollAtual >= cloneTop - alturaTela * 0.95) {
            saltarParaPrimeiro();
        }
    }, { passive: true });

    // [CORRIGIDO] Fallback: IntersectionObserver no clone (mais confiável no celular)
    if (clonePrimeiro) {
        const obsClone = new IntersectionObserver(entries => {
            entries.forEach(entry => {
                if (entry.isIntersecting && entry.intersectionRatio > 0.1) {
                    saltarParaPrimeiro();
                }
            });
        }, { threshold: [0.1] });
        obsClone.observe(clonePrimeiro);
    }

    // [CORRIGIDO] Fallback extra: scrollend (navegadores que suportam)
    if ("onscrollend" in window && clonePrimeiro) {
        feed.addEventListener("scrollend", () => {
            if (saltando) return;
            if (feed.scrollTop >= clonePrimeiro.offsetTop - 10) {
                saltarParaPrimeiro();
            }
        }, { passive: true });
    }

    // Dica de swipe
    let scrollTimer = null;
    feed.addEventListener("scroll", () => {
        feed.classList.add("scrolled");
        clearTimeout(scrollTimer);
        scrollTimer = setTimeout(() => feed.classList.remove("scrolled"), 800);
    }, { passive: true });

    // Som no primeiro toque
    let somAtivado = false;
    function ativarSomPrimeiroToque(e) {
        if (somAtivado) return;
        if (e.target.closest(".action-btn") || e.target.closest(".offer-popup")) return;

        const slides = document.querySelectorAll(".video-slide:not(.clone-primeiro)");
        const visivel = [...slides].find(s => {
            const r = s.getBoundingClientRect();
            return r.top >= -10 && r.top < window.innerHeight * 0.5;
        });
        if (visivel) {
            const v = visivel.querySelector(".video-player");
            v.muted = false;
            const im = visivel.querySelector(".icon-muted");
            const is = visivel.querySelector(".icon-sound");
            if (im) im.style.display = "none";
            if (is) is.style.display = "block";
        }
        somAtivado = true;
        document.removeEventListener("touchstart", ativarSomPrimeiroToque);
        document.removeEventListener("click", ativarSomPrimeiroToque);
    }
    document.addEventListener("touchstart", ativarSomPrimeiroToque, { once: true });
    document.addEventListener("click", ativarSomPrimeiroToque, { once: true });
}

document.addEventListener("DOMContentLoaded", iniciar);