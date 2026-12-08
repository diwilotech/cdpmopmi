-- Dónde viven los documentos de los proyectos: en la app (archivos subidos) o en una fuente externa (Google Drive, OneDrive, SharePoint…)
ALTER TABLE pm_oficina ADD COLUMN docs_modo TEXT;        -- app | externo
ALTER TABLE pm_oficina ADD COLUMN docs_proveedor TEXT;   -- drive | onedrive | sharepoint | otro
ALTER TABLE pm_oficina ADD COLUMN docs_raiz TEXT;        -- enlace a la carpeta principal donde se crean las carpetas de los proyectos
