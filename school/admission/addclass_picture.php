<?php
include_once("../connections/connection.php");

	//get current session 
	$qu_ses = mysql_query("SELECT session from schoolassess.current_session");
	$sess = mysql_fetch_array($qu_ses);
	$gt_sess = $sess['session'];
	
	$class = $_POST['class'];
	$dpt = $_POST['classgt1'];
	
	//get level
	$gt_level = mysql_query("SELECT levelid from schoolinfo.class
						WHERE cid ='$class'");
	 $ft_level = mysql_fetch_assoc($gt_level);
	 $level = $gt_level['levelid'];
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>St Francis' - Monthly Fees Collected</title>

<link rel="stylesheet" type="text/css" href="../style/main.css" />
<link rel="stylesheet" type="text/css" href="../style/login_style.css" />
<link rel="stylesheet" type="text/css" href="../style/css/ui-lightness/jquery-ui-1.8.16.custom.css" />

<script type="text/javascript" src="../script/js/jquery-1.6.2.min.js" ></script>
<script type="text/javascript" src="../script/js/jquery-1.7.min.js" ></script>
<script type="text/javascript" src="../script/schooldata.js"> </script>
<script type="text/javascript" src="../script/js/jquery-ui-1.8.16.custom.min.js" ></script>




</head>

<body>
		
		<div id="container" class=" ui-widget ui-corner-all">
        
                    <div id="content">  <!--begins  content-->
                     
                                <table border="0" id="left_first_table">
                                		
               		  <tr>
                                        
 
                                                
                                              
                                          <td width="78%" class="main_content">
                                                	
                                                    
                                              <table class="ui-corner-all" border="0" id='mid' style="margin-top:3%;">
             
          
          
          <tr>    
          		<td colspan="6">
                <?php
				if(isset($_POST['send']))
				{
					
					$num = 1;
						
						if(($class == ''))
						{
							echo "Please make sure your select class before submiting"; exit;
						}
						
						else 
						{
							if ($dpt =='')
							{
								$query = mysql_query("SELECT concat(lname, ' ', fname, ' ', IFNULL(mname, ' ')) as name, regno,
		t1.total_amount,t1.amount_left, t1.amount_paid from schoolacc.student_fees_list as t1
		left JOIN schoolinfo.student_tb as t2 on t1.studid = t2.studid
		WHERE  t1.cid = '$class' and session ='$gt_sess' and transfere =0 and dead =0 
											and completed =0 
											order by lname, fname") or die(mysql_error());
							}
							else
							{
						
$query = mysql_query("SELECT concat(lname, ' ', fname, ' ', IFNULL(mname, ' ')) as name, regno,
		t1.total_amount,t1.amount_left, t1.amount_paid from schoolacc.student_fees_list as t1
		left JOIN schoolinfo.student_tb as t2 on t1.studid = t2.studid
		WHERE  t1.cid = '$class' and session ='$gt_sess' and transfere =0 and dead =0 
											and completed =0 and cfid = '$dpt'
											order by lname, fname") or die(mysql_error());
							}
						}
						
						$qu_class = mysql_query("SELECT class from schoolinfo.class WHERE cid = '$class'");
						$rw_class = mysql_fetch_array($qu_class);
						$class = $rw_class['class'];
	
					?>
              </td>
              
                    </tr>
                    
                    <tr align="center">
                    	<td colspan="5"  style="font-weight:bold; color:#006"> <?php  echo "LIST OF STUDENTS IN ". $class;  ?></td>
                    
                    </tr>
                    
                    <tr style="background-color:#336; color:#EEE; font-weight:bold; font-size:14px">
                    <td width="16%" > No.</td>
                     <td > Name of Student ==>>	 Student ID	</td>
                      </tr>
                  
                  <?php
				  while($row = mysql_fetch_array($query))
				  {
					  $regno = $row['regno'];
					  if($num%2 ==1)
					  {
				  ?>
					 
                    
                    <tr style="background-color:#DDD">
                    <td > <?php  echo $num; ?></td>
                     <td >
                     
            <?php  
			
			 echo "<a href='addpics.php?regno=$regno&level=$level'>";
			echo $row['name'] . " ===>> ".$regno; 
			echo "</a>";
			?></td>
                      </tr>
                   
                   <?php
					  }
                    if($num%2 == 0)
					  {
				  ?>
					 
                    
                    <tr style="background-color:#FFF">
                   <td > <?php  echo $num; ?></td>
                     <td > 
                     
					  <?php  
					  echo "<a href='addpics.php?regno=$regno&level=$level'>";
					  echo $row['name'] . " ===>> ".$row['regno'];
					  echo "</a>";
					   ?></td>
                      </tr>
                   
                   <?php
					  }
				   $num++;
				  }
                   
				}
				
				
				
				?>
                
             
          
        
                                              </table>
                                                
                                                
                                                
                                                
                                              
                                                
                                                
                                                
                                                
                                                
                                                
                                                
                                                
                                                
        </td>
                                                
                                                
                                                
                                                
                                            
                                        
                                  </tr>
                      </table>
                                
                                
                                
                                  
                               
          </div><!--ends main content -->
                    
                    
        
        			
                    
                    <div id="footer_top"></div>
                   
        
        
        </div>
	<?php
	
	mysql_close($schoolcon);
	?>			
</body>
</html>