output "cliente_public_ip" {
  description = "Dirección IPv4 pública de la VM del portal de clientes."
  value       = oci_core_instance.portal["cliente"].public_ip
}

output "admin_public_ip" {
  description = "Dirección IPv4 pública de la VM del portal de administración."
  value       = oci_core_instance.portal["admin"].public_ip
}

output "destino_oci" {
  description = "Identificadores de la tenancy, compartment y región incluidos en el plan."
  value = {
    tenancy_ocid     = var.tenancy_ocid
    compartment_ocid = var.compartment_ocid
    compartment_name = data.oci_identity_compartment.target.name
    region           = var.region
  }
}

output "dimensionamiento_vm" {
  description = "Forma y recursos configurados por VM."
  value = {
    forma               = var.shape
    ocpu                = var.ocpus
    memoria_gb          = var.memory_gbs
    volumen_arranque_gb = var.boot_volume_size_gbs
    vpu_por_gb          = var.boot_volume_vpus_per_gb
    cantidad            = length(local.portals)
  }
}
