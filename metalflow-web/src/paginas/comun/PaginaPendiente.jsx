import { Link } from 'react-router';
import useTituloDocumento from '../../componentes/useTituloDocumento.js';

/**
 * Aviso provisional para las secciones que se incorporan en entregas
 * posteriores del desarrollo. Desaparece a medida que cada sección se
 * implementa.
 */
export default function PaginaPendiente({ seccion }) {
    useTituloDocumento(seccion.texto);

    return (
        <>
            <h1>{seccion.texto}</h1>
            <div className="aviso aviso--atencion" role="status">
                <p>
                    Esta sección ({seccion.casoDeUso}) se incorpora en la entrega {seccion.entrega} del
                    desarrollo del cliente.
                </p>
            </div>
            <p><Link to="/">Volver al panel principal</Link></p>
        </>
    );
}