variable "tenancy_ocid" {
  type        = string
  description = "OCID de la tenancy OCI nueva."
}
variable "user_ocid" {
  type        = string
  description = "OCID del usuario OCI usado por Terraform."
}
variable "fingerprint" {
  type        = string
  description = "Huella de la llave API del usuario OCI."
}
variable "private_key_path" {
  type        = string
  description = "Ruta temporal de la llave API OCI en el runner."
  sensitive   = true
}
variable "compartment_ocid" {
  type        = string
  description = "OCID del compartment textilflow en la tenancy nueva."
}
variable "region" {
  type        = string
  description = "Identificador de la región OCI nueva."
}
variable "ssh_public_key" {
  type        = string
  description = "Llave pública dedicada para el acceso de Ansible."
  sensitive   = true
}
variable "ssh_ingress_cidr" {
  type        = string
  description = "CIDR real del runner de Ansible autorizado para SSH a ambas VM."
  validation {
    condition     = can(cidrhost(var.ssh_ingress_cidr, 0)) && var.ssh_ingress_cidr != "0.0.0.0/0"
    error_message = "ssh_ingress_cidr debe ser un bloque CIDR válido y no puede abrir SSH a Internet."
  }
}
variable "availability_domain_index" {
  type        = number
  description = "Índice del dominio de disponibilidad de la región."
  default     = 0
  validation {
    condition     = var.availability_domain_index >= 0 && floor(var.availability_domain_index) == var.availability_domain_index
    error_message = "availability_domain_index debe ser un entero no negativo."
  }
}
variable "shape" {
  type        = string
  description = "Forma OCI candidata para cada VM de portales."
  default     = "VM.Standard.E4.Flex"
}
variable "ocpus" {
  type        = number
  description = "Cantidad de OCPU por VM."
  default     = 1
  validation {
    condition     = var.ocpus >= 1 && var.ocpus <= 64 && floor(var.ocpus) == var.ocpus
    error_message = "ocpus debe ser un entero entre 1 y 64."
  }
}
variable "memory_gbs" {
  type        = number
  description = "Memoria en GB por VM."
  default     = 4
  validation {
    condition     = var.memory_gbs >= var.ocpus && var.memory_gbs <= var.ocpus * 64 && floor(var.memory_gbs) == var.memory_gbs
    error_message = "memory_gbs debe ser un entero entre 1 y 64 GB por OCPU."
  }
}
variable "boot_volume_size_gbs" {
  type        = number
  description = "Tamaño del volumen de arranque de cada VM, en GB."
  default     = 60
  validation {
    condition     = var.boot_volume_size_gbs >= 50 && floor(var.boot_volume_size_gbs) == var.boot_volume_size_gbs
    error_message = "boot_volume_size_gbs debe ser un entero de al menos 50 GB."
  }
}
variable "boot_volume_vpus_per_gb" {
  type        = number
  description = "Rendimiento del volumen de arranque de cada VM, en VPU por GB."
  default     = 10
  validation {
    condition     = var.boot_volume_vpus_per_gb >= 10 && var.boot_volume_vpus_per_gb <= 120 && var.boot_volume_vpus_per_gb % 10 == 0
    error_message = "boot_volume_vpus_per_gb debe ser un múltiplo de 10 entre 10 y 120."
  }
}
