require 'json'

package = JSON.parse(File.read(File.join(__dir__, '..', 'package.json')))

Pod::Spec.new do |s|
  s.name           = 'KlenzerLiveActivity'
  s.version        = package['version']
  s.summary        = package['description']
  s.description    = package['description']
  s.license        = package['license']
  s.author         = package['author']
  s.homepage       = 'https://klenzer.online'
  s.platforms      = { :ios => '15.1' }
  s.swift_version  = '5.9'
  s.source         = { git: 'https://github.com/samayhuf-star/klenzer.git' }
  s.static_framework = true
  s.source_files   = '*.{h,m,mm,swift}'
  s.dependency 'ExpoModulesCore'
  s.weak_frameworks = 'ActivityKit', 'WidgetKit'
end
