terraform {
  required_version = ">= 1.6.0, < 2.0.0"
  required_providers {
    oci = { source = "oracle/oci", version = "~> 6.0" }
  }
  # Configure the new OCI account's Object Storage S3-compatible bucket in CI.
  backend "s3" {}
}

provider "oci" {
  tenancy_ocid     = var.tenancy_ocid
  user_ocid        = var.user_ocid
  fingerprint      = var.fingerprint
  private_key_path = var.private_key_path
  region           = var.region
}

locals {
  availability_domain = try(
    data.oci_identity_availability_domains.available.availability_domains[var.availability_domain_index].name,
    null
  )
  ubuntu_image_id = try(data.oci_core_images.ubuntu.images[0].id, null)
  oracle_services = [
    for service in data.oci_core_services.available.services : service
    if can(regex("(?i)^All .* Services In Oracle Services Network$", service.name))
  ]
}

data "oci_identity_availability_domains" "available" {
  compartment_id = var.tenancy_ocid
}

data "oci_identity_compartment" "target" {
  id = var.compartment_ocid
}

data "oci_core_images" "ubuntu" {
  compartment_id           = var.compartment_ocid
  operating_system         = "Canonical Ubuntu"
  operating_system_version = "24.04"
  shape                    = var.shape
  sort_by                  = "TIMECREATED"
  sort_order               = "DESC"
}

data "oci_core_services" "available" {}

resource "oci_core_vcn" "textilflow" {
  compartment_id = var.compartment_ocid
  cidr_blocks    = ["10.40.0.0/16"]
  display_name   = "textilflow-vcn"
  dns_label      = "textilflow"
}

resource "oci_core_nat_gateway" "outbound" {
  compartment_id = var.compartment_ocid
  vcn_id         = oci_core_vcn.textilflow.id
  display_name   = "textilflow-nat"
}

resource "oci_core_service_gateway" "oracle_services" {
  compartment_id = var.compartment_ocid
  vcn_id         = oci_core_vcn.textilflow.id
  display_name   = "textilflow-services"

  dynamic "services" {
    for_each = local.oracle_services
    content {
      service_id = services.value.id
    }
  }

  lifecycle {
    precondition {
      condition     = length(local.oracle_services) == 1
      error_message = "No se encontró el servicio regional de Oracle Services Network requerido para Bastion."
    }
  }
}

resource "oci_core_route_table" "private" {
  compartment_id = var.compartment_ocid
  vcn_id         = oci_core_vcn.textilflow.id
  display_name   = "textilflow-private-routes"

  route_rules {
    destination       = "0.0.0.0/0"
    destination_type  = "CIDR_BLOCK"
    network_entity_id = oci_core_nat_gateway.outbound.id
  }

  dynamic "route_rules" {
    for_each = local.oracle_services
    content {
      destination       = route_rules.value.cidr_block
      destination_type  = "SERVICE_CIDR_BLOCK"
      network_entity_id = oci_core_service_gateway.oracle_services.id
    }
  }
}

resource "oci_core_security_list" "bastion" {
  compartment_id = var.compartment_ocid
  vcn_id         = oci_core_vcn.textilflow.id
  display_name   = "textilflow-bastion-endpoint"

  egress_security_rules {
    protocol    = "all"
    destination = "0.0.0.0/0"
  }
}

resource "oci_core_security_list" "compute" {
  compartment_id = var.compartment_ocid
  vcn_id         = oci_core_vcn.textilflow.id
  display_name   = "textilflow-private-compute"

  ingress_security_rules {
    protocol = "6"
    source   = "10.40.1.0/24"
    tcp_options {
      min = 22
      max = 22
    }
  }

  egress_security_rules {
    protocol    = "all"
    destination = "0.0.0.0/0"
  }
}

resource "oci_core_subnet" "bastion" {
  compartment_id             = var.compartment_ocid
  vcn_id                     = oci_core_vcn.textilflow.id
  cidr_block                 = "10.40.1.0/24"
  display_name               = "textilflow-bastion-private"
  dns_label                  = "bastion"
  prohibit_public_ip_on_vnic = true
  route_table_id             = oci_core_route_table.private.id
  security_list_ids          = [oci_core_security_list.bastion.id]
}

resource "oci_core_subnet" "compute" {
  compartment_id             = var.compartment_ocid
  vcn_id                     = oci_core_vcn.textilflow.id
  cidr_block                 = "10.40.2.0/24"
  display_name               = "textilflow-compute-private"
  dns_label                  = "compute"
  prohibit_public_ip_on_vnic = true
  route_table_id             = oci_core_route_table.private.id
  security_list_ids          = [oci_core_security_list.compute.id]
}

resource "oci_bastion_bastion" "textilflow" {
  bastion_type                 = "standard"
  compartment_id               = var.compartment_ocid
  target_subnet_id             = oci_core_subnet.bastion.id
  client_cidr_block_allow_list = [var.bastion_client_cidr]
  name                         = "textilflow-deploy"
  max_session_ttl_in_seconds   = 3600
}

resource "oci_core_instance" "portal" {
  compartment_id      = var.compartment_ocid
  availability_domain = local.availability_domain
  display_name        = "textilflow-portals"
  shape               = var.shape

  lifecycle {
    precondition {
      condition = (
        data.oci_identity_compartment.target.name == "textilflow" &&
        data.oci_identity_compartment.target.state == "ACTIVE" &&
        data.oci_identity_compartment.target.is_accessible
      )
      error_message = "El OCID debe pertenecer al compartment activo y accesible llamado textilflow en la tenancy autenticada."
    }

    precondition {
      condition     = local.availability_domain != null
      error_message = "El índice de dominio de disponibilidad no existe en la región seleccionada."
    }

    precondition {
      condition     = local.ubuntu_image_id != null
      error_message = "No se encontró una imagen Canonical Ubuntu 24.04 compatible con la forma seleccionada."
    }
  }

  dynamic "shape_config" {
    for_each = endswith(var.shape, ".Flex") ? [1] : []
    content {
      ocpus         = var.ocpus
      memory_in_gbs = var.memory_gbs
    }
  }

  create_vnic_details {
    subnet_id        = oci_core_subnet.compute.id
    assign_public_ip = false
  }

  source_details {
    source_type             = "image"
    source_id               = local.ubuntu_image_id
    boot_volume_size_in_gbs = var.boot_volume_size_gbs
    boot_volume_vpus_per_gb = var.boot_volume_vpus_per_gb
  }

  metadata = { ssh_authorized_keys = var.ssh_public_key }
}
