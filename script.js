/*
 * REPUBLICAR | ADS
 * Feed vertical com ofertas por tempo.
 * Dados vêm de config.json (mesma pasta).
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
function criarSlide(videoConfig) {
    const clone = template.content.cloneNode(true);
    const slide = clone.querySelector(".video-slide");
    const video = clone.querySelector(".video-player");

    video.src = videoConfig.video;

    const estado = {
        ofertaAtual: null,
        ofertasFechadas: new Set()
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

    function verificarOfertas() {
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
            estado.ofertaAtual = null;
            popup.classList.remove("active");
        }
    }

    video.addEventListener("timeupdate", verificarOfertas);
    video.addEventListener("seeked", verificarOfertas);
    video.addEventListener("error", () => console.error("Erro no vídeo:", videoConfig.video));

    clone.querySelector(".share-btn").addEventListener("click", compartilharSite);

    const soundBtn  = clone.querySelector(".sound-btn");
    const iconMuted = soundBtn.querySelector(".icon-muted");
    const iconSound = soundBtn.querySelector(".icon-sound");

    soundBtn.addEventListener("click", () => {
        video.muted = !video.muted;
        iconMuted.style.display = video.muted ? "block" : "none";
        iconSound.style.display = video.muted ? "none"  : "block";
    });
    iconMuted.style.display = "block";
    iconSound.style.display = "none";

    const observer = new IntersectionObserver(entries => {
        entries.forEach(entry => {
            if (entry.isIntersecting && entry.intersectionRatio > 0.6) {
                video.currentTime = 0;
                video.play().catch(() => {});

                // Reexibe a dica de swipe ao entrar em um novo slide
                feed.classList.remove("scrolled");
            } else {
                video.pause();
                popup.classList.remove("active");
                estado.ofertaAtual = null;
            }
        });
    }, { threshold: [0, 0.6, 1] });
    observer.observe(slide);

    return slide;
}

/* =========================================================
   CARREGA config.json
   ========================================================= */
async function carregarConfig() {
    try {
        const resp = await fetch("config.json", { cache: "no-store" });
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
                <p style="font-size:13px;color:#aaa;margin-top:12px;">
                    Dica: abra via servidor local (<code>python -m http.server</code>)
                    ou publique no GitHub Pages.
                </p>
            </div>`;
        return;
    }

    config.videos.forEach(cfg => feed.appendChild(criarSlide(cfg)));

    // Esconde a dica enquanto o usuário rola; reexibe 0,8s após parar
    let scrollTimer = null;
    feed.addEventListener("scroll", () => {
        feed.classList.add("scrolled");
        clearTimeout(scrollTimer);
        scrollTimer = setTimeout(() => feed.classList.remove("scrolled"), 800);
    }, { passive: true });

    let somAtivado = false;
    function ativarSomPrimeiroToque(e) {
        if (somAtivado) return;
        if (e.target.closest(".action-btn") || e.target.closest(".offer-popup")) return;

        const slides = document.querySelectorAll(".video-slide");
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