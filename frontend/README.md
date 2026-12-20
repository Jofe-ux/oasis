# Panel de Oasis (React + TypeScript)

Pantallas: billar, piscina, ventas, inventario, reservas, caja con gráficos, configuración, página web y usuarios.
Usa TanStack Query para los datos y Recharts para los gráficos. Los tipos de la API se generan del esquema OpenAPI de Django.

## Compilar (Django lo sirve en /panel)
    npm install
    npm run build

Genera `backend/publico/panel/`, que no se sube a Git. En producción se compila al desplegar.

## Desarrollar con recarga en vivo
Con Django corriendo en el puerto 8100 (`python manage.py runserver 8100` dentro de `backend`):

    npm run dev

Abre `http://localhost:5173/panel/`. Las llamadas a `/api` se redirigen a Django.

## Pruebas y tipos
    npm test          # el cálculo del cobro contra los 1.000 casos de la versión Node
    npm run tipos     # regenera src/api/esquema.d.ts (antes: python manage.py spectacular --file esquema.yml)

## Reglas
Sin `any`, un solo cliente de API (`src/api/cliente.ts`), los errores del servidor se muestran tal cual a la persona.
El monto en vivo usa aritmética entera para dar los mismos centavos que el servidor.
