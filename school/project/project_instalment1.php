<?php
include_once("../connections/connection.php");	
	
$query = mysql_query("SELECT 	projectid, proj_name, comp_name, person_award, year from schoolinfo.project
					 ORDER BY completed, proj_name") or die(mysql_error());
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>St Francis' - Admission</title>


<link rel="stylesheet" type="text/css" href="../style/main.css" />
<link rel="stylesheet" type="text/css" href="../style/login_style.css" />
<link rel="stylesheet" type="text/css" href="../style/css/ui-lightness/jquery-ui-1.8.16.custom.css" />
<script type="text/javascript" src="../script/js/jquery-1.6.2.min.js" ></script>
<script type="text/javascript" src="../script/js/jquery-1.7.min.js" ></script>

<script type="text/javascript" src="../script/js/jquery-ui-1.8.16.custom.min.js" ></script>




</head>

<body>
		
		<div id="container" class=" ui-widget ui-corner-all">
        
		 
                  
                    <div id="content">  <!--begins  content-->
                     
                                <table border="0" id="left_first_table">
                                		
                                		<tr>
                                        
           
                                                <td width="58%" class="main_content">
                                                	
                                                    
                                                    <table class="ui-corner-all" border="0" id='mid' style="margin-top:-3%;">
                                                    
                                                    		<tr class="me">
                                                    		  <td class="ui-corner-top" colspan="3" style="padding:1%;">PROJECT INSTALLMENT PAYMENT</td> </tr>
                                                            <tr>
                                                              <td colspan="3" style="color:#09C; font-weight:bold;">&nbsp;</td> 
                                                      </tr>
                                                            
           
       <?php
	   while($row_com = mysql_fetch_assoc($query))
	   {
	   ?>  
     <tr>
       <td colspan="3">&nbsp;
       <?php
	  		 $ids = $row_com['projectid'];
					echo "<a href='project_instalment.php?projectid=$ids'>";
					echo $row_com['proj_name']. " ----->> " . $row_com['comp_name']. " ---->> ". $row_com['person_award'] . 
						" --->> " .			 $row_com['year'];
					echo "</a>";
		
		?>       
       </td> </tr>
       <?php
	   }
	   ?>
                                                            <tr id='bgg'><td width="20%"></td> <td width="59%">
                                                            
                                                           
                                                            </td> <td width="21%"></td></tr>
             
       
       
       <tr> 
       <td colspan="3">&nbsp;</td>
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