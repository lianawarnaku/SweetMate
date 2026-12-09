Pod::Spec.new do |s|
  s.name = 'SweetMateReceiptScanner'
  s.version = '1.0.0'
  s.summary = 'On-device receipt capture and text recognition'
  s.description = s.summary
  s.license = { :type => 'Proprietary' }
  s.author = 'SweetMate'
  s.homepage = 'https://sweetmate.info'
  s.platforms = { :ios => '16.4' }
  s.swift_version = '5.9'
  s.source = { :git => 'https://github.com/lianawarnaku/SweetMate.git' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.frameworks = 'Vision', 'VisionKit', 'UIKit', 'AVFoundation'
  s.source_files = '**/*.swift'
end
