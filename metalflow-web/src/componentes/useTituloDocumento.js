import { useEffect } from 'react';

/**
 * Asigna el título de la pestaña del navegador. Cada página dispone de un
 * título propio, que los lectores de pantalla anuncian al navegar
 * (WCAG 2.4.2).
 */
export default function useTituloDocumento(titulo) {
    useEffect(() => {
        document.title = titulo ? `${titulo} · MetalFlow` : 'MetalFlow';
    }, [titulo]);
}