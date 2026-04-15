-- Script PostgreSQL para Neon
-- Objetivo: autenticacion y autorizacion con 3 tablas
-- Tablas: usuarios, permisos, usuarios_permisos

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- =========================
-- 1) TABLA USUARIOS
-- =========================
CREATE TABLE IF NOT EXISTS usuarios (
  id BIGSERIAL PRIMARY KEY,
  nombre_usuario VARCHAR(50) NOT NULL UNIQUE,
  correo VARCHAR(150) NOT NULL UNIQUE,
  contrasena_hash TEXT NOT NULL,
  nombre_completo VARCHAR(150) NOT NULL,
  fecha_nacimiento DATE,
  telefono VARCHAR(20),
  direccion VARCHAR(255),
  rol VARCHAR(30) NOT NULL DEFAULT 'Usuario',
  estado VARCHAR(20) NOT NULL DEFAULT 'Activo',
  es_superadmin BOOLEAN NOT NULL DEFAULT FALSE,
  ultimo_inicio_sesion_en TIMESTAMPTZ,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  actualizado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT chk_usuarios_estado
    CHECK (estado IN ('Activo', 'Inactivo', 'Bloqueado')),
  CONSTRAINT chk_usuarios_telefono
    CHECK (telefono IS NULL OR telefono ~ '^[0-9]{8,20}$')
);

CREATE INDEX IF NOT EXISTS idx_usuarios_correo ON usuarios (correo);
CREATE INDEX IF NOT EXISTS idx_usuarios_estado ON usuarios (estado);

-- Trigger para actualizar actualizado_en
CREATE OR REPLACE FUNCTION establecer_actualizado_en()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.actualizado_en := NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_usuarios_actualizado_en ON usuarios;
CREATE TRIGGER trg_usuarios_actualizado_en
BEFORE UPDATE ON usuarios
FOR EACH ROW
EXECUTE FUNCTION establecer_actualizado_en();

-- =========================
-- 2) TABLA PERMISOS
-- =========================
CREATE TABLE IF NOT EXISTS permisos (
  id BIGSERIAL PRIMARY KEY,
  codigo VARCHAR(50) NOT NULL UNIQUE,
  nombre VARCHAR(100) NOT NULL,
  descripcion TEXT,
  activo BOOLEAN NOT NULL DEFAULT TRUE,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT chk_permisos_codigo
    CHECK (codigo ~ '^[a-z]+:[a-z]+$')
);

CREATE INDEX IF NOT EXISTS idx_permisos_codigo ON permisos (codigo);

-- =========================
-- 3) TABLA USUARIOS_PERMISOS
-- =========================
CREATE TABLE IF NOT EXISTS usuarios_permisos (
  usuario_id BIGINT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  permiso_id BIGINT NOT NULL REFERENCES permisos(id) ON DELETE CASCADE,
  asignado_por BIGINT REFERENCES usuarios(id) ON DELETE SET NULL,
  asignado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (usuario_id, permiso_id)
);

CREATE INDEX IF NOT EXISTS idx_usuarios_permisos_usuario ON usuarios_permisos (usuario_id);
CREATE INDEX IF NOT EXISTS idx_usuarios_permisos_permiso ON usuarios_permisos (permiso_id);

-- =========================
-- DATOS
-- =========================
-- No se insertan datos de ejemplo. Todos los registros deben crearse
-- mediante los formularios/frontend y endpoints del backend.

COMMIT;

-- Las queries parametrizadas de aplicacion estan en:
-- database/neon_auth_queries.sql
