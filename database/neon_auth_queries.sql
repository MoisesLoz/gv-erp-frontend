-- Consultas parametrizadas para backend
-- Estas consultas NO se ejecutan como migracion completa en Neon.
-- Deben usarse desde tu API/servicio con sentencias preparadas.

-- 1) INICIO DE SESION (correo + contrasena)
-- Parametros: $1=correo, $2=contrasena_plana
SELECT u.id, u.nombre_usuario, u.correo, u.nombre_completo, u.fecha_nacimiento, u.telefono, u.direccion, u.rol, u.estado, u.es_superadmin, COALESCE(array_agg(p.codigo) FILTER (WHERE p.codigo IS NOT NULL), ARRAY[]::VARCHAR[]) AS permisos FROM usuarios u LEFT JOIN usuarios_permisos up ON up.usuario_id = u.id LEFT JOIN permisos p ON p.id = up.permiso_id AND p.activo = TRUE WHERE u.correo = $1 AND u.estado = 'Activo' AND u.contrasena_hash = crypt($2, u.contrasena_hash) GROUP BY u.id;

-- Registrar ultimo login (ejecutar si login exitoso)
-- Parametros: $1=usuario_id
UPDATE usuarios SET ultimo_inicio_sesion_en = NOW() WHERE id = $1;

-- 2) CREAR USUARIO (creado por admin)
-- Parametros:
-- $1=nombre_usuario, $2=correo, $3=contrasena_plana, $4=nombre_completo,
-- $5=fecha_nacimiento, $6=telefono, $7=direccion, $8=rol, $9=estado
INSERT INTO usuarios (nombre_usuario, correo, contrasena_hash, nombre_completo, fecha_nacimiento, telefono, direccion, rol, estado) VALUES ($1, $2, crypt($3, gen_salt('bf', 12)), $4, $5, $6, $7, COALESCE($8, 'Usuario'), COALESCE($9, 'Activo')) RETURNING id;

-- Asignar permisos iniciales al usuario creado (opcional)
-- Parametros: $1=usuario_id_nuevo, $2=text[] codigos_permiso, $3=asignado_por
INSERT INTO usuarios_permisos (usuario_id, permiso_id, asignado_por) SELECT $1, p.id, $3 FROM permisos p WHERE p.codigo = ANY($2) ON CONFLICT (usuario_id, permiso_id) DO NOTHING;

-- 3) REGISTRAR USUARIO (registro publico)
-- Parametros: $1=nombre_usuario, $2=correo, $3=contrasena_plana, $4=nombre_completo, $5=fecha_nacimiento, $6=telefono, $7=direccion
INSERT INTO usuarios (nombre_usuario, correo, contrasena_hash, nombre_completo, fecha_nacimiento, telefono, direccion, rol, estado) VALUES ($1, $2, crypt($3, gen_salt('bf', 12)), $4, $5, $6, $7, 'Usuario', 'Activo') RETURNING id;

-- 4) ACTUALIZAR USUARIO (perfil)
-- Parametros: $1=usuario_id, $2=nombre_completo, $3=fecha_nacimiento, $4=telefono, $5=direccion, $6=estado, $7=rol
UPDATE usuarios SET nombre_completo = COALESCE($2, nombre_completo), fecha_nacimiento = COALESCE($3, fecha_nacimiento), telefono = COALESCE($4, telefono), direccion = COALESCE($5, direccion), estado = COALESCE($6, estado), rol = COALESCE($7, rol) WHERE id = $1 RETURNING id, nombre_usuario, correo, nombre_completo, fecha_nacimiento, telefono, direccion, rol, estado;

-- 5) ACTUALIZAR CONTRASENA
-- Parametros: $1=usuario_id, $2=contrasena_actual, $3=contrasena_nueva
UPDATE usuarios SET contrasena_hash = crypt($3, gen_salt('bf', 12)) WHERE id = $1 AND contrasena_hash = crypt($2, contrasena_hash) RETURNING id;

-- 6) ASIGNAR PERMISOS (reemplaza lista completa)
-- Parametros: $1=usuario_id, $2=text[] codigos_permiso, $3=asignado_por
WITH eliminados AS (DELETE FROM usuarios_permisos WHERE usuario_id = $1), insertados AS (INSERT INTO usuarios_permisos (usuario_id, permiso_id, asignado_por) SELECT $1, p.id, $3 FROM permisos p WHERE p.codigo = ANY($2) ON CONFLICT (usuario_id, permiso_id) DO NOTHING RETURNING 1) SELECT COUNT(*)::INT AS permisos_asignados FROM insertados;

-- 7) Obtener usuario con permisos (para cargar perfil/tabla)
-- Parametros: $1=usuario_id
SELECT u.id, u.nombre_usuario, u.correo, u.nombre_completo, u.fecha_nacimiento, u.telefono, u.direccion, u.rol, u.estado, u.es_superadmin, COALESCE(array_agg(p.codigo) FILTER (WHERE p.codigo IS NOT NULL), ARRAY[]::VARCHAR[]) AS permisos FROM usuarios u LEFT JOIN usuarios_permisos up ON up.usuario_id = u.id LEFT JOIN permisos p ON p.id = up.permiso_id AND p.activo = TRUE WHERE u.id = $1 GROUP BY u.id;
