import React, {useEffect, useState} from 'react';
import {
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Sparkles,
  X,
} from 'lucide-react';

export interface TutorialStep {
  targetId: string;
  title: string;
  description: string;
  badge: string;
}

const TUTORIAL_STEPS: TutorialStep[] = [
  {
    targetId: 'tour-tabs',
    badge: 'Paso 1 de 9 • Pestañas Persistentes',
    title: 'Multi-Pestañas que Nunca se Pierden',
    description:
      'Crea varias pestañas con "+ Nueva Pestaña" para analizar un videojuego, una serie y una película al mismo tiempo. Cada pestaña se mantiene abierta aunque cierres la app y se guarda automáticamente hasta que la finalices o la cierres (×). Si la cierras con contenido, te dará opción de guardar hasta donde avanzaste; si no agregaste nada, se cierra al instante.',
  },
  {
    targetId: 'tour-new-review',
    badge: 'Paso 2 de 9 • Nueva Reseña',
    title: 'Botón + Nueva Reseña',
    description:
      'Inicia una plantilla en blanco en la pestaña actual. Si ya escribiste datos en esa pestaña, la app te preguntará si deseas guardar tu progreso o borrarlo antes de limpiar.',
  },
  {
    targetId: 'tour-ficha',
    badge: 'Paso 3 de 9 • Ficha Técnica',
    title: '1. Ficha Técnica y Estado de Avance',
    description:
      'Registra el título, medio (Juego, Cine o Serie), plataforma y horas o episodios. Elige si sigues "En Progreso / Sin Terminar" o si ya está "Completado / Terminado".',
  },
  {
    targetId: 'tour-sessions',
    badge: 'Paso 4 de 9 • Bitácora',
    title: '2. Bitácora de Sesiones',
    description:
      'Guarda apuntes rápidos después de cada partida o episodio. Luego puedes convertir cualquier sesión en un punto "+ Positivo" o "+ Negativo" con un solo clic.',
  },
  {
    targetId: 'tour-points',
    badge: 'Paso 5 de 9 • Ponderación 1/5 a 5/5',
    title: '3. Puntos Positivos (+) y Negativos (-)',
    description:
      'Añade lo mejor y lo peor asignando un peso de impacto del 1/5 (leve) al 5/5 (determinante o crítico). Todos los textos y pesos se pueden editar o eliminar en cualquier momento.',
  },
  {
    targetId: 'tour-sections',
    badge: 'Paso 6 de 9 • Apartados',
    title: '4. Apartados Detallados Personalizables',
    description:
      'Usa plantillas de Juego o Cine/Series, edita los títulos de cada apartado, reordénalos, dales nota del 1/5 al 5/5 o agrega tus propios apartados personalizados.',
  },
  {
    targetId: 'tour-verdict',
    badge: 'Paso 7 de 9 • Motor Steam',
    title: 'Veredicto Ponderado Estilo Steam',
    description:
      'Calcula automáticamente tu calificación sobre 10, la barra de porcentaje positivo vs negativo, la etiqueta estilo Steam y alertas especiales si hay fallos graves (4/5 o 5/5).',
  },
  {
    targetId: 'tour-generator',
    badge: 'Paso 8 de 9 • Opinión y Guardado',
    title: '5. Generador de Opinión, Guardado y Publicación',
    description:
      'Redacta tu crítica en 3 modos: Solo Manual, IA Completa o Híbrido (Tú + IA). Cópiala en Texto Limpio o BBCode Steam, guárdala para continuar después, finalízala o publícala en el Servidor Comunitario.',
  },
  {
    targetId: 'tour-community-header',
    badge: 'Paso 9 de 9 • Servidor y Herramientas',
    title: 'Servidor Comunitario, Historial, Respaldo y App',
    description:
      'En "Comunidad" ves reseñas de otros usuarios y el Puntaje General sumado entre todos. En "Mis Obras" retomas análisis guardados, en "Respaldo Externo" exportas .json/.txt, y en "App .EXE / Móvil" la instalas en Android, iOS o Windows.',
  },
];

interface InteractiveTutorialProps {
  isOpen: boolean;
  onComplete: () => void;
}

export const InteractiveTutorial: React.FC<InteractiveTutorialProps> = ({
  isOpen,
  onComplete,
}) => {
  const [stepIndex, setStepIndex] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);

  const currentStep = TUTORIAL_STEPS[stepIndex];

  useEffect(() => {
    if (!isOpen) {
      setStepIndex(0);
      return;
    }

    const updatePosition = () => {
      const el = document.querySelector(
        `[data-tour="${currentStep.targetId}"]`,
      ) as HTMLElement | null;
      if (el) {
        el.scrollIntoView({behavior: 'smooth', block: 'center', inline: 'nearest'});
        const r = el.getBoundingClientRect();
        setRect(r);
      } else {
        setRect(null);
      }
    };

    const timer = setTimeout(updatePosition, 160);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);

    return () => {
      clearTimeout(timer);
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [isOpen, stepIndex, currentStep.targetId]);

  if (!isOpen) return null;

  const isLast = stepIndex === TUTORIAL_STEPS.length - 1;
  const viewportHeight =
    typeof window !== 'undefined' ? window.innerHeight : 800;
  const viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 1200;

  // Calcular si la tarjeta de explicación va debajo o arriba del foco
  const cardTop = (() => {
    if (!rect) return Math.max(24, viewportHeight / 2 - 140);
    const spaceBelow = viewportHeight - rect.bottom;
    if (spaceBelow >= 230) {
      return Math.min(rect.bottom + 18, viewportHeight - 230);
    }
    const spaceAbove = rect.top;
    if (spaceAbove >= 230) {
      return Math.max(16, rect.top - 220);
    }
    return Math.max(16, viewportHeight - 240);
  })();

  const cardLeft = (() => {
    if (!rect || viewportWidth < 640) return 16;
    const preferred = rect.left + rect.width / 2 - 220;
    return Math.min(Math.max(16, preferred), viewportWidth - 456);
  })();

  return (
    <div className="fixed inset-0 z-[70] pointer-events-auto">
      {/* Fondo oscuro con recorte spotlight (zoom y opacidad) */}
      {rect ? (
        <div
          style={{
            position: 'fixed',
            top: Math.max(4, rect.top - 6),
            left: Math.max(4, rect.left - 6),
            width: Math.min(viewportWidth - 8, rect.width + 12),
            height: rect.height + 12,
            boxShadow: '0 0 0 9999px rgba(6, 10, 16, 0.82)',
            transform: 'scale(1.015)',
          }}
          className="rounded-xl border-2 border-steam-blue ring-4 ring-steam-blue/35 transition-all duration-300 pointer-events-none"
        />
      ) : (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-xs pointer-events-none" />
      )}

      {/* Tarjeta flotante explicativa */}
      <div
        style={
          viewportWidth >= 640
            ? {
                position: 'fixed',
                top: cardTop,
                left: cardLeft,
                width: 440,
              }
            : {
                position: 'fixed',
                bottom: 16,
                left: 16,
                right: 16,
              }
        }
        className="bg-steam-topbar border border-steam-blue/60 rounded-2xl p-5 shadow-2xl space-y-3.5 animate-modal"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded bg-steam-blue/20 text-steam-blue border border-steam-blue/40">
              <Sparkles className="w-3 h-3" />
              {currentStep.badge}
            </span>
            <h3 className="text-base font-black text-white leading-snug">
              {currentStep.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onComplete}
            title="Saltar tutorial"
            className="text-steam-muted hover:text-white p-1 rounded cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs sm:text-sm text-steam-text leading-relaxed">
          {currentStep.description}
        </p>

        {/* Indicadores de progreso */}
        <div className="flex items-center gap-1 pt-1">
          {TUTORIAL_STEPS.map((s, idx) => (
            <button
              key={s.targetId}
              type="button"
              onClick={() => setStepIndex(idx)}
              aria-label={`Ir al paso ${idx + 1}`}
              className={`h-1.5 rounded-full transition-all cursor-pointer ${
                idx === stepIndex
                  ? 'w-6 bg-steam-pos'
                  : idx < stepIndex
                    ? 'w-2.5 bg-steam-blue/60'
                    : 'w-2 bg-white/15'
              }`}
            />
          ))}
        </div>

        <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/10">
          <button
            type="button"
            onClick={onComplete}
            className="text-[11px] font-semibold text-steam-muted hover:text-white transition cursor-pointer"
          >
            Omitir tutorial
          </button>

          <div className="flex items-center gap-2">
            {stepIndex > 0 && (
              <button
                type="button"
                onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
                className="px-3 py-1.5 rounded-lg bg-[#101822] hover:bg-steam-cardLight text-white text-xs font-bold border border-white/10 flex items-center gap-1 transition cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Anterior
              </button>
            )}

            {isLast ? (
              <button
                type="button"
                onClick={onComplete}
                className="btn-steam-green px-4 py-1.5 rounded-lg text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5 shadow cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                ¡Entendido, empezar!
              </button>
            ) : (
              <button
                type="button"
                onClick={() =>
                  setStepIndex((i) =>
                    Math.min(TUTORIAL_STEPS.length - 1, i + 1),
                  )
                }
                className="btn-steam-blue px-4 py-1.5 rounded-lg text-xs font-extrabold uppercase tracking-wider flex items-center gap-1 shadow cursor-pointer"
              >
                Siguiente
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
