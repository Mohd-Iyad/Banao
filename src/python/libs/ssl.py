# For the simulated board only. Nothing leaves this computer before the browser itself opens the page, and the browser does the real
# safe part. So the board talks to it without keys, and a program with https works as it is.
CERT_NONE = 0
CERT_OPTIONAL = 1
CERT_REQUIRED = 2
PROTOCOL_TLS_CLIENT = 0
PROTOCOL_TLS_SERVER = 1


class SSLContext:
    def __init__(self, protocol=PROTOCOL_TLS_CLIENT):
        self.verify_mode = CERT_NONE

    def load_cert_chain(self, certfile, keyfile=None):
        pass

    def load_verify_locations(self, cafile=None, cadata=None):
        pass

    def wrap_socket(self, sock, server_side=False, do_handshake_on_connect=True, server_hostname=None, client_id=None):
        return sock


def create_default_context(purpose=None, cafile=None, capath=None, cadata=None):
    return SSLContext()


def wrap_socket(sock, server_side=False, key=None, cert=None, cert_reqs=CERT_NONE, cadata=None, server_hostname=None, do_handshake=True):
    return sock
