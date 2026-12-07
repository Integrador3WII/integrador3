output "bastion_id" {
  description = "OCID del Bastion usado para acceso administrativo temporal."
  value       = oci_bastion_bastion.textilflow.id
}

output "instance_id" {
  description = "OCID de la VM privada que aloja ambos portales."
  value       = oci_core_instance.portal.id
}

output "instance_private_ip" {
  description = "Dirección privada de la VM; no se asigna una IP pública."
  value       = oci_core_instance.portal.private_ip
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
  description = "Forma y recursos configurados para la VM de ambos portales."
  value = {
    forma               = var.shape
    ocpu                = var.ocpus
    memoria_gb          = var.memory_gbs
    volumen_arranque_gb = var.boot_volume_size_gbs
    vpu_por_gb          = var.boot_volume_vpus_per_gb
    cantidad            = 1
  }
}
