<?php
include_once("../connections/connection.php");
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>St Francis' - Promotion</title>


<link rel="stylesheet" type="text/css" href="../style/main.css" />
<link rel="stylesheet" type="text/css" href="../style/login_style.css" />
<link rel="stylesheet" type="text/css" href="../style/css/ui-lightness/jquery-ui-1.8.16.custom.css" />
<script type="text/javascript" src="../script/js/jquery-1.6.2.min.js" ></script>
<script type="text/javascript" src="../script/js/jquery-1.7.min.js" ></script>

<script type="text/javascript" src="../script/js/jquery-ui-1.8.16.custom.min.js" ></script>

<style type="text/css" >
	a: linked{color:#F06;}
</style>


</head>

<body>
		
		<div id="container" class=" ui-widget ui-corner-all">
        
		 
                    
                    
                  
                    <div id="content">  <!--begins  content-->
                     
                                <table border="0" id="left_first_table">
                                		
                                		<tr>
          
                                          <td width="78%" class="main_content">
                                                	
                                                    
                                              <table class="ui-corner-all" border="0" id='mid' style="margin-top:3%;">
                                                    
                                               		  <tr class="me">
                                               		    <td class="ui-corner-top" colspan="3" style="padding:1%;">STUDENTS Promotion</td> </tr>
                                                      <tr>
                                                        <td colspan="3" style="color:#09C; font-weight:bold;">Select the pupils you want to promot</td> 
                                                </tr>
         
          <tr>
          <td colspan="3">
     <?php
			if(isset($_GET['send']))
			{
				$class = $_GET['class'];
				$csession = $_GET['session'];
				$clf = $_GET['classgt1'];
				
				if ($clf =='')
				{
					$query = mysql_query("SELECT distinct(t1.studid), t2.regno, concat(t2.lname, ' ', t2.fname, ' ',
									 IFNULL(t2.mname, ' ')) as name, t1.session, t1.cid,t2.sex
									from schoolassess.assessment as t1
									left JOIN schoolinfo.student_tb as t2 on t2.studid = t1.studid
									WHERE t1.session = '$csession' and t1.cid = '$class'  AND t2.transfere =0 and t2.dead =0
									order by t2.lname, t2.fname") or die(mysql_error());
					
				}else
				{
				$query = mysql_query("SELECT distinct(t1.studid), t2.regno, concat(t2.lname, ' ', t2.fname, ' ',
									 IFNULL(t2.mname, ' ')) as name, t1.session, t1.cid,t2.sex
									from schoolassess.assessment as t1
									left JOIN schoolinfo.student_tb as t2 on t2.studid = t1.studid
									WHERE t1.session = '$csession' and t1.cid = '$class' and t2.cfid = '$clf' AND t2.transfere =0 and t2.dead =0
									order by t2.lname, t2.fname") or die(mysql_error());
				}
				
				if(mysql_num_rows($query)==0)
				{
						echo "Record does not exist in the database";
				}
				else
				{
				
				while($row = mysql_fetch_array($query))
				{
						$ids = $row['studid'];
						$cls = $row['cid'];
					echo "<a href='promotion2.php?studid=$ids&session=$csession&class=$cls&cd=$clf'>";
					echo $row['regno'] . " ----->> " . $row['name'].  " --->> " . $row['sex']. "<br/><br/>";
					echo "</a>";
				}
				}
			}
	 ?>        
     </td>
     
     	</tr>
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

<!--  
1 get the class list
2. get the pupils in the class
3. use a link to selesct the dedials of each pupils and  update the promotion details of that pupils
4 update the conduct, interst, and attitude of each pupils in the class


->