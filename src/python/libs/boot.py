# For the simulated board only: programs that ask for tls get the ssl.py beside this file
import sys, ssl
sys.modules['tls'] = ssl
