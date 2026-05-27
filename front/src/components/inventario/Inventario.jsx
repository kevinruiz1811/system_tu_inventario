import React from "react";
import BoxAdmin from "../BoxAdmin/BoxAdmin";
import { ProductsGestion } from "../products/Products.jsx";

export default function Inventario() {
  return <BoxAdmin content={<ProductsGestion />} />;
}
