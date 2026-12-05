# TextilFlow Mobile

Aplicación móvil del operador de producción del
Proyecto Integrador TextilFlow.

## Tecnologías

- React Native
- Expo SDK 58
- TypeScript
- Expo Router
- Supabase Auth
- Deno
- Jest

## Requisitos

- Node.js 22
- npm
- Git
- Deno
- Navegador web
- Expo Go para pruebas compatibles en Android

## Instalación

Desde la carpeta apps/mobile:

npm ci

## Configuración

Copiar .env.example como .env y configurar
la URL y la clave pública de Supabase.

Nunca utilizar claves service_role en la aplicación.

## Ejecutar en modo demostración

EXPO_PUBLIC_APP_MODE=demo npx expo start --web --localhost --port 8081

## Ejecutar con integración real

Terminal 1:

bash scripts/start-mobile-backend.sh

Terminal 2:

EXPO_PUBLIC_APP_MODE=api npx expo start --web --localhost --port 8081

Configurar previamente los endpoints locales en .env.

## Verificar el backend

curl http://127.0.0.1:8080/health

## Pruebas automatizadas

npm test

## Verificación TypeScript

npx tsc --noEmit

## Verificación Expo

npx expo-doctor

## Funcionalidades

- Autenticación de operadores.
- Consulta de tareas asignadas.
- Dashboard de producción.
- Lectura de códigos QR.
- Detalle de pedidos.
- Validación de avances de producción.
- Validación de controles de calidad.
- Validación de evidencias fotográficas.
- Consulta de historial.
- Notificaciones internas.
- Perfil del operador.

## Estado de integración

El backend local funciona en modo de validación.

Las operaciones de escritura no modifican la base
de datos compartida.

La persistencia de producción, inspecciones,
evidencias y notificaciones requiere autorización
del equipo y revisión de las políticas de seguridad.

Las pruebas positivas con pedidos reales requieren
tareas asignadas al operador de pruebas.

El backend localhost permite pruebas web en la misma
computadora. Las pruebas Android con integración real
requieren configurar una conexión autorizada.

## Resultados de pruebas

- 27 suites aprobadas.
- 680 pruebas automatizadas aprobadas.
- TypeScript sin errores.
- Expo Doctor: 20/20 verificaciones.
