output "cliente_public_ip" {
  description = "Public IPv4 address of the customer portal VM."
  value       = oci_core_instance.portal["cliente"].public_ip
}

output "admin_public_ip" {
  description = "Public IPv4 address of the admin portal VM."
  value       = oci_core_instance.portal["admin"].public_ip
}
