import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
} from "react-leaflet";

export default function MapaRuta({ clientes }) {
  const clientesValidos = clientes.filter(
    (c) => c.latitud && c.longitud
  );

  const centro =
    clientesValidos.length > 0
      ? [clientesValidos[0].latitud, clientesValidos[0].longitud]
      : [4.60971, -74.08175];

  return (
    <MapContainer
      center={centro}
      zoom={13}
      style={{
        height: "450px",
        width: "100%",
        borderRadius: "15px",
        marginBottom: "20px",
      }}
    >
      <TileLayer
        attribution='&copy; OpenStreetMap'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />

      {clientesValidos.map((cliente) => (
        <Marker
          key={cliente.id}
          position={[cliente.latitud, cliente.longitud]}
        >
          <Popup>
            <div>
              <h3>{cliente.nombre}</h3>

              <p>
                <strong>Deuda:</strong>
                <br />
                ${cliente.deuda_total}
              </p>

              <p>
                <strong>Ventas pendientes:</strong>
                <br />
                {cliente.ventas_pendientes}
              </p>

              <a
                href={`https://www.google.com/maps?q=${cliente.latitud},${cliente.longitud}`}
                target="_blank"
                rel="noreferrer"
              >
                Ver en Google Maps
              </a>
            </div>
          </Popup>
        </Marker>
      ))}
    </MapContainer>
  );
}