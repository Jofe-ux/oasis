import re

# Nombres de archivo permitidos en la carpeta de fotos: solo nombres simples, sin rutas.
NOMBRE_FOTO = re.compile(r'[\w.-]+\.(?:jpg|png|webp)', re.ASCII)
