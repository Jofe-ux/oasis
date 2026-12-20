// Tipos de la API. Los de entrada y salida salen del esquema OpenAPI (npm run tipos);
// la configuración llega como un diccionario libre, así que se describe aquí a mano.
import type { components } from './esquema';

type Esquemas = components['schemas'];

export type Cuenta = Esquemas['CuentaOut'];
export type Linea = Esquemas['LineaOut'];
export type Producto = Esquemas['ProductoOut'];
export type Reserva = Esquemas['ReservaOut'];
export type Cobro = Esquemas['CobroOut'];
export type Movimiento = Esquemas['MovimientoOut'];
export type Usuario = Esquemas['UsuarioOut'];
export type Rol = Usuario['rol'];
export type Regla = Esquemas['ReglaOut'];

export interface Sesion { usuario: Usuario | null; sinUsuarios: boolean; pideCodigo: boolean }

export interface Mesa { id: number; nombre: string; precio: number }
export interface Especial { nombre: string; dias: number[]; desde: string; hasta: string; precio: number }
export interface Paquete { nombre: string; precio: number; bloqueaPiscina: boolean }
export interface Servicio { titulo: string; lugar: string; texto: string; foto: string; precio: '' | 'billar' | 'piscina' | 'eventos' }
export interface Dia { abierto: boolean; de: string; a: string }

export interface Config {
  negocio: {
    nombre: string; eslogan: string; descripcion: string; telefono: string; whatsapp: string; direccion: string;
    mapa: string; coordenadas: string; facebook: string; instagram: string; tiktok: string;
  };
  apariencia: { principal: string; acento: string; oscuro: string; logo: string; portada: string; fotoNosotros: string };
  nosotros: { titulo: string; texto: string };
  servicios: Servicio[];
  galeria: string[];
  horarios: { publicar: boolean; dias: Dia[] };
  preguntas: { p: string; r: string }[];
  billar: Regla & { mesas: Mesa[]; especiales: Especial[] };
  piscina: Regla & { modo: 'persona' | 'grupo'; precio: number };
  paquetes: Paquete[];
  metodosPago: string[];
  mostrarPrecios: boolean;
}
export type SeccionConfig = keyof Config;

export interface Estado {
  ahora: number;
  hoy: string;
  config: Config;
  cuentas: Cuenta[];
  productos: Producto[];
  reservas: Reserva[];
  alquilada: string | null;
}
