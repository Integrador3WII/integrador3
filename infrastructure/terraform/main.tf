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
  portals = {
    cliente = "textilflow-cliente"
    admin   = "textilflow-admin"
  }
}

data "oci_identity_availability_domains" "available" {
  compartment_id = var.tenancy_ocid
}

data "oci_core_images" "ubuntu" {
  compartment_id           = var.compartment_ocid
  operating_system         = "Canonical Ubuntu"
  operating_system_version = "24.04"
  shape                    = var.shape
  sort_by                  = "TIMECREATED"
  sort_order               = "DESC"
}

resource "oci_core_vcn" "textilflow" {
  compartment_id = var.compartment_ocid
  cidr_blocks    = ["10.40.0.0/16"]
  display_name   = "textilflow-vcn"
  dns_label      = "textilflow"
}

resource "oci_core_internet_gateway" "internet" {
  compartment_id = var.compartment_ocid
  vcn_id         = oci_core_vcn.textilflow.id
  display_name   = "textilflow-internet"
  enabled        = true
}

resource "oci_core_route_table" "public" {
  compartment_id = var.compartment_ocid
  vcn_id         = oci_core_vcn.textilflow.id
  route_rules {
    destination       = "0.0.0.0/0"
    destination_type  = "CIDR_BLOCK"
    network_entity_id = oci_core_internet_gateway.internet.id
  }
}

resource "oci_core_security_list" "web" {
  compartment_id = var.compartment_ocid
  vcn_id         = oci_core_vcn.textilflow.id
  display_name   = "textilflow-portals"

  dynamic "ingress_security_rules" {
    for_each = toset([22, 80, 443])
    content {
      protocol = "6"
      source   = ingress_security_rules.value == 22 ? var.ssh_ingress_cidr : "0.0.0.0/0"
      tcp_options {
        min = ingress_security_rules.value
        max = ingress_security_rules.value
      }
    }
  }

  egress_security_rules {
    protocol    = "all"
    destination = "0.0.0.0/0"
  }
}

resource "oci_core_subnet" "public" {
  compartment_id             = var.compartment_ocid
  vcn_id                     = oci_core_vcn.textilflow.id
  cidr_block                 = "10.40.1.0/24"
  display_name               = "textilflow-public"
  dns_label                  = "public"
  prohibit_public_ip_on_vnic = false
  route_table_id             = oci_core_route_table.public.id
  security_list_ids          = [oci_core_security_list.web.id]
}

resource "oci_core_instance" "portal" {
  for_each = local.portals

  compartment_id      = var.compartment_ocid
  availability_domain = data.oci_identity_availability_domains.available.availability_domains[var.availability_domain_index].name
  display_name        = each.value
  shape               = var.shape

  dynamic "shape_config" {
    for_each = endswith(var.shape, ".Flex") ? [1] : []
    content {
      ocpus         = var.ocpus
      memory_in_gbs = var.memory_gbs
    }
  }

  create_vnic_details {
    subnet_id        = oci_core_subnet.public.id
    assign_public_ip = true
  }

  source_details {
    source_type = "image"
    source_id   = data.oci_core_images.ubuntu.images[0].id
  }

  metadata = { ssh_authorized_keys = var.ssh_public_key }
}
