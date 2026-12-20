# Pruebas de punta a punta (Playwright)

Abren un navegador de verdad y usan el sistema como lo haría una persona. Cada ejecución levanta su propio Django
en el puerto 8101 con una base de datos vacía en una carpeta temporal: **nunca tocan tus datos**.

    npm install
    npm test            # compila el panel, arranca Django y corre los recorridos
    npm run test:ver    # lo mismo, con el navegador a la vista

Usan el Edge que trae Windows (no hay que descargar nada). En otro equipo: `CANAL=chrome npm test`.

## Recorridos
1. **Primer día:** crear la cuenta del dueño, configurar una mesa, cargar un producto, abrir la mesa, agregar bebidas, cobrar y ver la caja.
2. **Cajero:** crear el usuario, entrar como cajero, comprobar que no ve ni puede pedir lo del administrador, vender y ver la caja sin costos.
3. **Reserva y web:** reservar con adelanto, cobrar el saldo, ver el día ocupado en la web pública y editar la página desde el panel.

Además, cada prueba falla si el navegador registra un error de consola o una violación de la política de seguridad (CSP).
