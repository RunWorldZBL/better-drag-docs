require 'xcodeproj'

project = Xcodeproj::Project.new('WebSmoke.xcodeproj')
host = project.new_target(:application, 'Host', :ios, '17.0')
tests = project.new_target(:ui_test_bundle, 'Smoke', :ios, '17.0')
[host, tests].each do |target|
  target.add_file_references([project.main_group.new_file("#{target.name}.swift")])
  target.build_configurations.each do |config|
    config.build_settings.update(
      'PRODUCT_BUNDLE_IDENTIFIER' => "local.betterdrag.web.#{target.name}",
      'GENERATE_INFOPLIST_FILE' => 'YES',
      'TARGETED_DEVICE_FAMILY' => '1',
      'SWIFT_VERSION' => '5.0'
    )
    if target == host
      config.build_settings['INFOPLIST_KEY_UILaunchScreen_Generation'] = 'YES'
      config.build_settings['INFOPLIST_KEY_UIApplicationSceneManifest_Generation'] = 'YES'
    else
      config.build_settings['TEST_TARGET_NAME'] = host.name
    end
  end
end
tests.add_dependency(host)
project.save
scheme = Xcodeproj::XCScheme.new
scheme.configure_with_targets(host, tests)
scheme.save_as(project.path, 'WebSmoke')
