variable "tenancy_ocid" { type = string }
variable "user_ocid" { type = string }
variable "fingerprint" { type = string }
variable "private_key_path" { type = string }
variable "compartment_ocid" { type = string }
variable "region" { type = string }
variable "ssh_public_key" { type = string }
variable "ssh_ingress_cidr" {
  type        = string
  description = "CIDR permitted to reach port 22. Scope this to a fixed-IP runner or other trusted source."
  validation {
    condition     = can(cidrhost(var.ssh_ingress_cidr, 0))
    error_message = "ssh_ingress_cidr must be a valid CIDR block."
  }
}
variable "availability_domain_index" {
  type    = number
  default = 0
}
variable "shape" {
  type    = string
  default = "VM.Standard.E2.1.Micro"
}
variable "ocpus" {
  type    = number
  default = 1
}
variable "memory_gbs" {
  type    = number
  default = 1
}
