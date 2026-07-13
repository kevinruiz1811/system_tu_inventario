import React from "react";
import {
  Box,
  Container,
  Paper,
  Typography,
  Divider,
  Button,
  Stack,
} from "@mui/material";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import { useNavigate } from "react-router-dom";

function LegalLayout({ titulo, children }) {
  const navigate = useNavigate();
  return (
    <Box sx={{ bgcolor: "#f5f7fa", minHeight: "100vh", py: { xs: 2, sm: 4 } }}>
      <Container maxWidth="md">
        <Button
          startIcon={<ArrowBackIcon />}
          onClick={() => navigate(-1)}
          sx={{ mb: 2 }}
        >
          Volver
        </Button>
        <Paper sx={{ p: { xs: 3, sm: 5 }, borderRadius: 3 }}>
          <Typography variant="h4" fontWeight={800} color="primary.main" gutterBottom>
            {titulo}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            SurtiHogar · TuInventario — Última actualización: junio de 2026
          </Typography>
          <Divider sx={{ my: 2 }} />
          {children}
        </Paper>
        <Typography
          variant="caption"
          color="text.secondary"
          align="center"
          display="block"
          sx={{ mt: 2 }}
        >
          TuInventario · {new Date().getFullYear()}
        </Typography>
      </Container>
    </Box>
  );
}

const H = ({ children }) => (
  <Typography variant="h6" fontWeight={700} sx={{ mt: 3, mb: 1 }}>
    {children}
  </Typography>
);
const P = ({ children }) => (
  <Typography variant="body2" paragraph sx={{ lineHeight: 1.7, textAlign: "justify" }}>
    {children}
  </Typography>
);
const LI = ({ children }) => (
  <Typography component="li" variant="body2" sx={{ lineHeight: 1.7, mb: 0.5 }}>
    {children}
  </Typography>
);

export function PoliticaPrivacidad() {
  return (
    <LegalLayout titulo="Política de Tratamiento de Datos Personales">
      <P>
        En cumplimiento de la <b>Ley 1581 de 2012</b> y el Decreto 1377 de 2013, SurtiHogar
        (en adelante, “el Responsable”) informa la política de tratamiento de los datos
        personales que recolecta a través del sistema TuInventario.
      </P>

      <H>1. Responsable del tratamiento</H>
      <P>
        SurtiHogar — Sibaté, Cundinamarca, Colombia. Correo de contacto para el ejercicio de
        derechos: <b>protecciondatos@surtihogar.local</b>.
      </P>

      <H>2. Datos que recolectamos</H>
      <Box component="ul" sx={{ pl: 3, mb: 2 }}>
        <LI>Datos de identificación: nombre, documento de identidad (cédula).</LI>
        <LI>Datos de contacto: teléfono y dirección.</LI>
        <LI>Datos financieros: ingreso base mensual y obligaciones declaradas.</LI>
        <LI>
          Datos de la persona de referencia (tercero): nombre y teléfono, los cuales solo se
          registran con la autorización previa del titular y del propio tercero.
        </LI>
      </Box>

      <H>3. Finalidad del tratamiento</H>
      <P>
        Los datos se tratan exclusivamente para: (i) evaluar la capacidad de pago y otorgar
        cupos de crédito; (ii) gestionar las ventas a crédito, cuotas y abonos; (iii) emitir
        comprobantes de venta; (iv) realizar gestiones de cobranza; y (v) cumplir obligaciones
        legales y contables.
      </P>

      <H>4. Medidas de seguridad</H>
      <P>
        Los datos sensibles (cédula, teléfono, dirección e información financiera) se almacenan{" "}
        <b>cifrados en reposo</b>. El acceso al sistema está protegido por autenticación y
        controlado por roles. No compartimos los datos con terceros sin autorización, salvo
        obligación legal.
      </P>

      <H>5. Derechos del titular</H>
      <P>
        Como titular, usted tiene derecho a conocer, actualizar, rectificar y suprimir sus
        datos, así como a revocar la autorización otorgada. Para ejercerlos, puede solicitarlo
        al correo indicado en la sección 1, o pedir al comercio el reporte de sus datos
        personales registrados.
      </P>

      <H>6. Autorización</H>
      <P>
        Al registrarse como cliente, el titular autoriza de manera previa, expresa e informada
        el tratamiento de sus datos conforme a esta política. La autorización queda registrada
        con fecha y hora en el sistema.
      </P>
    </LegalLayout>
  );
}

export function Terminos() {
  return (
    <LegalLayout titulo="Términos y Condiciones de Uso">
      <H>1. Objeto</H>
      <P>
        TuInventario es un sistema de gestión de inventario y ventas a crédito de uso interno
        del comercio SurtiHogar. Estos términos regulan su utilización.
      </P>

      <H>2. Naturaleza de los comprobantes</H>
      <P>
        Los documentos que el sistema genera son <b>comprobantes internos de venta</b> y{" "}
        <b>no constituyen factura electrónica válida ante la DIAN</b>. No reemplazan la
        facturación fiscal exigida por la normativa tributaria colombiana. La emisión de
        factura electrónica con validez fiscal requiere la integración con un proveedor
        tecnológico autorizado.
      </P>

      <H>3. Crédito e intereses</H>
      <P>
        Las ventas a crédito se rigen por el sistema de amortización francesa. Las tasas de
        interés de financiación y de mora se expresan en términos efectivos anuales (E.A.) y
        nunca superan el techo de usura certificado por la Superintendencia Financiera de
        Colombia. Cobrar por encima de dicho techo está prohibido por la ley.
      </P>

      <H>4. Mora</H>
      <P>
        Un cliente con cuotas vencidas no podrá realizar nuevas compras a crédito hasta
        ponerse al día. El detalle de las cuotas vencidas y el monto exacto para regularizar
        están disponibles en el detalle del cliente.
      </P>

      <H>5. Protección de datos</H>
      <P>
        El tratamiento de datos personales se rige por la Política de Tratamiento de Datos
        Personales, disponible en este mismo sistema, conforme a la Ley 1581 de 2012.
      </P>

      <H>6. Limitación de responsabilidad</H>
      <P>
        El sistema se ofrece “tal cual”. El comercio es responsable de mantener actualizados
        los parámetros legales (como el techo de usura) y de cumplir las obligaciones
        tributarias y de protección de datos que le correspondan.
      </P>
    </LegalLayout>
  );
}
